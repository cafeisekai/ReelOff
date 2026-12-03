// Discord channel → ReelOFF feed bridge.
// Uses the official Bot API (REST v10). The bot must be a member of the server and
// have "View Channel" + "Read Message History" in the target channel. The
// "Message Content Intent" must be enabled in the Developer Portal, otherwise
// Discord returns messages with empty attachment lists.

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
  return {
    id: ch.id,
    name: ch.name || `channel-${ch.id.slice(-4)}`,
    guildId: ch.guild_id || '@me',
  };
}

function posterFor(proxyUrl) {
  // Discord's media proxy can render a still frame of a video attachment.
  if (!proxyUrl || !DISCORD_MEDIA_HOST.test(proxyUrl)) return null;
  return `${proxyUrl}${proxyUrl.includes('?') ? '&' : '?'}format=jpeg&width=540`;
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
    channelName: channel.name,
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
      filename: att.filename || `discord-${att.id}`,
      width: att.width,
      height: att.height,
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
 * Reads 100-message windows at random points of the channel's history until
 * `minItems` media items are collected (or `maxAttempts` requests were made).
 */
export async function fetchRandomChannelMedia(
  token,
  channel,
  { minItems = 15, maxAttempts = 6, rand = Math.random, now = Date.now() } = {}
) {
  const items = [];
  const seen = new Set();
  let suspectIntent = false;

  for (let attempt = 0; attempt < maxAttempts && items.length < minItems; attempt++) {
    const before = randomSnowflakeBefore(channel.id, { rand, now });
    const messages = await api(
      token,
      `/channels/${channel.id}/messages?limit=100&before=${before}`
    );
    if (!Array.isArray(messages) || messages.length === 0) continue;
    if (looksLikeMissingIntent(messages)) suspectIntent = true;
    for (const item of extractMedia(messages, channel)) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      items.push(item);
    }
  }
  return { items, suspectIntent };
}

/** Finds a saved Discord video again (fresh CDN link) from the message it came from. */
export async function resolveSavedDiscord(token, rec) {
  if (!rec.channelId || !rec.messageId) return null;
  const msg = await api(token, `/channels/${rec.channelId}/messages/${rec.messageId}`);
  const guildId = rec.messageUrl?.match(/channels\/(\d+|@me)\//)?.[1] || '@me';
  const items = extractMedia([msg], { id: rec.channelId, name: rec.channelName, guildId });
  return items.find((it) => it.id === rec.key) || items[0] || null;
}

export function shuffleInPlace(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
