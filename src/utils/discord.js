// Discord channel → ReelOFF feed bridge.
// Uses the official Bot API (REST v10). The bot must be a member of the server and
// have "View Channel" + "Read Message History" in the target channel. The
// "Message Content Intent" must be enabled in the Developer Portal, otherwise
// Discord returns messages with empty attachment lists.

import { looksIncomplete, partFields, sortParts } from './playlist';

const API = 'https://discord.com/api/v10';

const VIDEO_EXT = /\.(mp4|webm|mov|m4v|mkv|3gp)(\?|$)/i;
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|bmp)(\?|$)/i;
const DISCORD_MEDIA_HOST = /^https:\/\/(cdn|media|images-ext-\d+)\.discordapp\.(com|net)\//i;

export class DiscordError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'DiscordError';
    this.status = status;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function explainStatus(status) {
  switch (status) {
    case 401:
      return 'Token bot tidak valid. Salin ulang token dari Discord Developer Portal.';
    case 403:
      return 'Bot tidak punya akses ke channel ini. Pastikan bot sudah diundang ke server dan punya izin "View Channel" + "Read Message History".';
    case 404:
      return 'Channel tidak ditemukan. Cek lagi Channel ID-nya, atau bot belum ada di server itu.';
    default:
      return `Discord menolak permintaan (HTTP ${status}).`;
  }
}

export function normalizeToken(token) {
  return (token || '').trim().replace(/^Bot\s+/i, '');
}

async function api(token, path) {
  const auth = normalizeToken(token);
  if (!auth) throw new DiscordError('Token bot belum diisi.', 0);

  for (let attempt = 0; attempt < 4; attempt++) {
    let res;
    try {
      res = await fetch(API + path, {
        headers: { Authorization: `Bot ${auth}`, 'User-Agent': 'ReelOFF (offline, 1.0)' },
      });
    } catch (_) {
      throw new DiscordError('Tidak bisa terhubung ke Discord. Cek koneksi internet.', 0);
    }

    if (res.status === 429) {
      const body = await res.json().catch(() => ({}));
      await sleep(Math.min(10, body.retry_after ?? 1) * 1000 + 150);
      continue;
    }
    if (!res.ok) throw new DiscordError(explainStatus(res.status), res.status);
    return res.json();
  }
  throw new DiscordError('Kena rate limit Discord. Coba lagi sebentar lagi.', 429);
}

/** Accepts a raw ID or a pasted link like https://discord.com/channels/<guild>/<channel>. */
export function parseChannelInput(input) {
  const text = (input || '').trim();
  const link = text.match(/channels\/(\d+|@me)\/(\d{15,25})/);
  if (link) return link[2];
  const id = text.match(/^\d{15,25}$/);
  return id ? id[0] : null;
}

export async function getChannelInfo(token, channelId) {
  const ch = await api(token, `/channels/${channelId}`);
  const guildId = ch.guild_id || '@me';
  return {
    id: ch.id,
    name: ch.name || `channel-${ch.id.slice(-4)}`,
    guildId,
    guildName: await getGuildName(token, guildId),
    // 0 = text, 5 = announcement, 15 = forum, 16 = media. Forums have no messages of
    // their own: every post is a thread.
    type: ch.type,
  };
}

/** Server name for the "@Server #channel" caption. Never throws. */
export async function getGuildName(token, guildId) {
  if (!guildId || guildId === '@me') return undefined;
  try {
    const g = await api(token, `/guilds/${guildId}`);
    return g?.name || undefined;
  } catch (_) {
    return undefined;
  }
}

/** Forum / media channels only contain threads. */
export const isForumChannel = (channel) => channel.type === 15 || channel.type === 16;

// ---------------------------------------------------------------------------
// Threads. A thread is its own channel: messages are read from /channels/{thread}/messages.
// ---------------------------------------------------------------------------
const MAX_ARCHIVED_PAGES = 3; // 3 x 100 newest archived threads per channel

function threadSource(t, channel) {
  return {
    id: t.id,
    name: t.name || `thread-${t.id.slice(-4)}`,
    guildId: channel.guildId,
    guildName: channel.guildName,
    parentId: channel.id,
    parentName: channel.name,
  };
}

/**
 * Lists the threads of a channel: all active ones plus the newest archived public ones.
 * Private archived threads are not listed (Discord requires Manage Threads for that).
 * Failures only mean "no threads"; the channel itself still plays.
 */
export async function fetchThreads(token, channel) {
  const found = new Map();

  try {
    if (channel.guildId && channel.guildId !== '@me') {
      const active = await api(token, `/guilds/${channel.guildId}/threads/active`);
      for (const t of active?.threads || []) {
        if (t.parent_id === channel.id) found.set(t.id, threadSource(t, channel));
      }
    }
  } catch (_) {
    /* no thread access: ignore */
  }

  try {
    let before = null;
    for (let page = 0; page < MAX_ARCHIVED_PAGES; page++) {
      const q = `?limit=100${before ? `&before=${encodeURIComponent(before)}` : ''}`;
      const res = await api(token, `/channels/${channel.id}/threads/archived/public${q}`);
      const list = res?.threads || [];
      for (const t of list) if (!found.has(t.id)) found.set(t.id, threadSource(t, channel));
      before = list[list.length - 1]?.thread_metadata?.archive_timestamp;
      if (!res?.has_more || !before) break;
    }
  } catch (_) {
    /* ignore, see above */
  }

  return [...found.values()];
}

/** Thread filter value meaning "the channel's own messages only, no threads". */
export const MAIN_ONLY = '__main__';

/**
 * Everything that should be read for a channel, given its threads and the chosen filter:
 * - a thread id: just that thread;
 * - MAIN_ONLY: just the channel itself;
 * - nothing chosen: the channel itself (unless it is a forum) plus, when asked for
 *   (always for forums), all of its threads.
 */
export function pickSources(channel, threads, { includeThreads, threadId = null } = {}) {
  const forum = isForumChannel(channel);
  if (threadId && threadId !== MAIN_ONLY) {
    const one = threads.find((t) => t.id === threadId);
    if (one) return [one];
  }
  if (threadId === MAIN_ONLY && !forum) return [channel];
  return [...(forum ? [] : [channel]), ...(includeThreads || forum ? threads : [])];
}

export async function resolveSources(token, channel, { includeThreads, threadId = null }) {
  const forum = isForumChannel(channel);
  const threads = includeThreads || forum || threadId ? await fetchThreads(token, channel) : [];
  return pickSources(channel, threads, { includeThreads, threadId });
}

function posterFor(proxyUrl) {
  // Discord's media proxy can render a still frame of a video attachment.
  if (!proxyUrl || !DISCORD_MEDIA_HOST.test(proxyUrl)) return null;
  return `${proxyUrl}${proxyUrl.includes('?') ? '&' : '?'}format=jpeg&width=540`;
}

// A small still picture (about 200 px wide) of an attachment, for lists and search results.
function thumbFor(proxyUrl) {
  if (!proxyUrl || !DISCORD_MEDIA_HOST.test(proxyUrl)) return null;
  return `${proxyUrl}${proxyUrl.includes('?') ? '&' : '?'}format=jpeg&width=200`;
}

function kindOf(contentType, name) {
  const type = (contentType || '').toLowerCase();
  if (type.startsWith('video/') || VIDEO_EXT.test(name || '')) return 'video';
  if (type.startsWith('image/') || IMAGE_EXT.test(name || '')) return 'image';
  return null;
}

function mediaFromParts(parts, msg, channel, out, seen) {
  const author = msg.author?.global_name || msg.author?.username || 'Discord';
  const base = {
    source: 'discord',
    channelId: channel.id,
    // For a thread, channelName/parentId point at the channel it belongs to so the
    // channel picker keeps working; threadName holds the thread's own title.
    channelName: channel.parentName || channel.name,
    parentId: channel.parentId || channel.id,
    threadName: channel.parentId ? channel.name : undefined,
    guildName: channel.guildName,
    messageId: msg.id,
    author,
    caption: (parts.content || msg.content || '').trim(),
    timestamp: msg.timestamp,
    messageUrl: `https://discord.com/channels/${channel.guildId}/${channel.id}/${msg.id}`,
  };

  for (const att of parts.attachments || []) {
    const kind = kindOf(att.content_type, att.filename);
    if (!kind || seen.has(att.id)) continue;
    seen.add(att.id);
    out.push({
      ...base,
      id: `dc-${att.id}`,
      kind,
      uri: att.url,
      posterUri: kind === 'video' ? posterFor(att.proxy_url) : att.proxy_url || att.url,
      thumbUri: thumbFor(att.proxy_url),
      filename: att.filename || `discord-${att.id}`,
      width: att.width,
      height: att.height,
      size: att.size,
      // Part N of a split video / picture N of a numbered set (see utils/playlist.js).
      ...partFields(att.filename),
    });
  }

  (parts.embeds || []).forEach((embed, i) => {
    const key = `${msg.id}-e${i}`;
    if (seen.has(key)) return;
    // gifv (Tenor/Giphy) and direct video links are proxied by Discord as mp4.
    const videoUrl = embed.video?.proxy_url;
    if (videoUrl && DISCORD_MEDIA_HOST.test(videoUrl)) {
      seen.add(key);
      out.push({
        ...base,
        id: `dc-${key}`,
        kind: 'video',
        uri: videoUrl,
        posterUri: embed.thumbnail?.proxy_url || null,
        filename: embed.title || `embed-${key}.mp4`,
        width: embed.video.width,
        height: embed.video.height,
      });
      return;
    }
    const imageUrl =
      embed.type === 'image' ? embed.thumbnail?.proxy_url || embed.thumbnail?.url : null;
    if (imageUrl) {
      seen.add(key);
      out.push({
        ...base,
        id: `dc-${key}`,
        kind: 'image',
        uri: imageUrl,
        posterUri: imageUrl,
        filename: `embed-${key}`,
        width: embed.thumbnail.width,
        height: embed.thumbnail.height,
      });
    }
  });
}

/** Turns raw Discord messages (newest first) into ReelOFF feed items. */
/** One page (up to 100) of a channel's or thread's messages, newest first. */
export async function fetchMessagesPage(token, channelId, { before, after, around } = {}) {
  const q = [
    'limit=100',
    before && `before=${before}`,
    after && `after=${after}`,
    around && `around=${around}`,
  ]
    .filter(Boolean)
    .join('&');
  const messages = await api(token, `/channels/${channelId}/messages?${q}`);
  return Array.isArray(messages) ? messages : [];
}

export function extractMedia(messages, channel) {
  const out = [];
  const seen = new Set();
  for (const msg of messages) {
    mediaFromParts(msg, msg, channel, out, seen);
    // Forwarded messages keep their media inside message_snapshots.
    for (const snap of msg.message_snapshots || []) {
      if (snap?.message) mediaFromParts(snap.message, msg, channel, out, seen);
    }
  }
  return out;
}

/**
 * True when Discord stripped every message body — the classic symptom of the
 * Message Content Intent being switched off for the bot.
 */
export function looksLikeMissingIntent(messages) {
  const userMessages = messages.filter((m) => m.type === 0 || m.type === 19);
  return (
    userMessages.length >= 5 &&
    userMessages.every(
      (m) =>
        !m.content &&
        !(m.attachments || []).length &&
        !(m.embeds || []).length &&
        !(m.message_snapshots || []).length
    )
  );
}

/**
 * Reads older and older pages of a channel until `minItems` media items are
 * collected, the channel runs out, or `maxPages` requests have been made.
 */
export async function fetchChannelMedia(token, channel, { before, minItems = 15, maxPages = 5 }) {
  const items = [];
  let cursor = before;
  let hasMore = true;
  let pages = 0;
  let suspectIntent = false;

  while (hasMore && pages < maxPages && items.length < minItems) {
    const query = `?limit=100${cursor ? `&before=${cursor}` : ''}`;
    const messages = await api(token, `/channels/${channel.id}/messages${query}`);
    pages++;
    if (!Array.isArray(messages) || messages.length === 0) {
      hasMore = false;
      break;
    }
    if (pages === 1 && !before && looksLikeMissingIntent(messages)) suspectIntent = true;
    items.push(...extractMedia(messages, channel));
    cursor = messages[messages.length - 1].id;
    if (messages.length < 100) hasMore = false;
  }

  return { items, cursor, hasMore, suspectIntent };
}

// ---------------------------------------------------------------------------
// Random sampling. Discord IDs ("snowflakes") embed a timestamp, and the messages
// endpoint can return the 100 messages sent right before any snowflake. Picking a
// random moment between the channel's creation and now therefore lands on a random
// part of the whole history without having to read it all.
// ---------------------------------------------------------------------------
const DISCORD_EPOCH = BigInt('1420070400000');
const SHIFT = BigInt(22);

/** Milliseconds since the Unix epoch encoded in a snowflake. */
export function snowflakeTime(id) {
  return Number((BigInt(id) >> SHIFT) + DISCORD_EPOCH);
}

/** The smallest snowflake created at the given time (ms since the Unix epoch). */
export function snowflakeAt(ms) {
  const since = BigInt(Math.max(0, Math.floor(ms))) - DISCORD_EPOCH;
  return (since < BigInt(0) ? BigInt(0) : since << SHIFT).toString();
}

export function randomSnowflakeBefore(channelId, { now = Date.now(), rand = Math.random } = {}) {
  const start = snowflakeTime(channelId);
  const span = Math.max(1, now - start);
  return snowflakeAt(start + Math.floor(rand() * span));
}

/**
 * Reads 100-message windows at random points of the history until `minItems` media
 * items are collected (or `maxAttempts` requests were made). With several sources
 * (a channel plus its threads) every request picks one of them at random.
 */
/**
 * Random media from a set of channels/threads. Each attempt picks a source and reads the 100
 * messages before a random moment of its life. That never reaches messages newer than the
 * moment drawn, so the newest uploads of a quiet source were almost never drawn (a thread
 * made months ago with four videos added yesterday showed only its old videos). To fix
 * that, the first time a source is picked its LATEST page is read instead; `latestSeen` is
 * the set of sources that already had that (the caller empties it on refresh).
 */
export async function fetchRandomMediaFromSources(
  token,
  sources,
  { minItems = 15, maxAttempts = 6, rand = Math.random, now = Date.now(), latestSeen } = {}
) {
  const items = [];
  const seen = new Set();
  let suspectIntent = false;
  if (!sources.length) return { items, suspectIntent };

  for (let attempt = 0; attempt < maxAttempts && items.length < minItems; attempt++) {
    const source = sources[Math.floor(rand() * sources.length)];
    let query = 'limit=100';
    if (latestSeen && !latestSeen.has(source.id)) {
      latestSeen.add(source.id); // newest messages first, once per source
    } else {
      query += `&before=${randomSnowflakeBefore(source.id, { rand, now })}`;
    }
    const messages = await api(token, `/channels/${source.id}/messages?${query}`);
    if (!Array.isArray(messages) || messages.length === 0) continue;
    if (!source.parentId && looksLikeMissingIntent(messages)) suspectIntent = true;
    for (const item of extractMedia(messages, source)) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      items.push(item);
    }
  }
  return { items, suspectIntent };
}

export function fetchRandomChannelMedia(token, channel, opts) {
  return fetchRandomMediaFromSources(token, [channel], opts);
}

/** The channel (or thread) a feed item / saved record came from, in `extractMedia` form. */
function channelOf(rec) {
  return {
    id: rec.channelId,
    name: rec.threadName || rec.channelName,
    parentId: rec.threadName ? rec.parentId : undefined,
    parentName: rec.threadName ? rec.channelName : undefined,
    guildId: rec.messageUrl?.match(/channels\/(\d+|@me)\//)?.[1] || '@me',
    guildName: rec.guildName,
  };
}

/** Finds a saved Discord video again (fresh CDN link) from the message it came from. */
export async function resolveSavedDiscord(token, rec) {
  if (!rec.channelId || !rec.messageId) return null;
  const msg = await api(token, `/channels/${rec.channelId}/messages/${rec.messageId}`);
  const items = extractMedia([msg], channelOf(rec));
  return items.find((it) => it.id === rec.key) || items[0] || null;
}

/** The channel or thread a feed item or saved record came from, in `extractMedia` form. */
export const sourceOfRecord = (rec) => channelOf(rec);

/** A saved-item style record for a catalog entry, so it can be found again with fresh links. */
export function recFromEntry(entry, source) {
  return {
    channelId: source.id,
    messageId: entry.m,
    key: entry.i,
    messageUrl: `https://discord.com/channels/${source.guildId}/${source.id}/${entry.m}`,
    threadName: source.parentId ? source.name : undefined,
    parentId: source.parentId || source.id,
    channelName: source.parentName || source.name,
    guildName: source.guildName,
  };
}

/**
 * Turns catalog entries (no links) into playable items with fresh links. Entries posted
 * close together share one request: it reads the messages around the first unresolved
 * entry and takes every wanted entry found there. Entries whose message is gone are skipped.
 */
export async function resolveEntries(token, source, entries, { maxRequests = 12 } = {}) {
  if (!entries.length) return [];
  const channel = channelOf(recFromEntry(entries[0], source));
  const wanted = new Set(entries.map((e) => e.i));
  const found = new Map();
  const gone = new Set();
  for (let requests = 0; requests < maxRequests; requests++) {
    const next = entries.find((e) => !found.has(e.i) && !gone.has(e.i));
    if (!next) break;
    const page = await fetchMessagesPage(token, source.id, { around: next.m });
    for (const item of extractMedia(page, channel))
      if (wanted.has(item.id)) found.set(item.id, item);
    if (!found.has(next.i)) gone.add(next.i);
  }
  return entries.map((e) => found.get(e.i)).filter(Boolean);
}

const idOf = (m) => BigInt(m.id);

/**
 * Finds the other parts of a split upload: reads the messages around the one the part
 * came from and keeps the videos whose names differ only by part number. When the name
 * says there are more parts (or numbers are missing) it reads further back and forth,
 * a couple of rounds at most. Returns the parts in order (the given item included).
 */
export async function fetchSeriesParts(token, item, { maxRounds = 2 } = {}) {
  if (!item.channelId || !item.messageId || !item.partBase) return [];
  const channel = channelOf(item);
  const found = [];
  let oldest = null;
  let newest = null;

  const absorb = (messages) => {
    if (!Array.isArray(messages)) return;
    for (const m of messages) {
      if (oldest === null || idOf(m) < oldest) oldest = idOf(m);
      if (newest === null || idOf(m) > newest) newest = idOf(m);
    }
    found.push(...extractMedia(messages, channel).filter((it) => it.kind === 'video'));
  };

  absorb(
    await api(token, `/channels/${item.channelId}/messages?around=${item.messageId}&limit=100`)
  );
  let parts = sortParts([item, ...found], item.partBase);

  for (let round = 0; round < maxRounds && looksIncomplete(parts); round++) {
    const [older, newer] = await Promise.all([
      oldest !== null
        ? api(token, `/channels/${item.channelId}/messages?before=${oldest}&limit=100`)
        : [],
      newest !== null
        ? api(token, `/channels/${item.channelId}/messages?after=${newest}&limit=100`)
        : [],
    ]);
    absorb(older);
    absorb(newer);
    parts = sortParts([item, ...found], item.partBase);
  }
  return parts;
}

export function shuffleInPlace(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
