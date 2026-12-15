// Local catalog of a Discord source (a channel or a thread): the names of every media
// file ever posted there, kept on the phone so searching and playlists do not have to ask
// Discord. Only metadata is stored (message id, file name, part number, ...). Media links
// expire after a day, so a fresh link is fetched from the message when something plays.
//
// The sync engine here is plain async code with its dependencies passed in (`deps`), so it
// runs the same in the app and in Node tests:
//   deps.fetchPage(sourceId, { before?, after? }) -> raw Discord messages (newest first)
//   deps.extract(messages, source)                -> media items (utils/discord extractMedia)
//   deps.store                                     -> { saveState, appendSegment }
//   deps.shouldStop()                              -> true to pause between requests
//   deps.onProgress(sourceId, state)               -> called after every checkpoint

const PAGE = 100;
const FLUSH_EVERY = 5; // pages (about 500 messages) per checkpoint
const DISCORD_EPOCH = 1420070400000;

export const emptyState = (id) => ({
  v: 1,
  id,
  newest: null,
  oldest: null,
  done: false,
  seq: 0,
  count: 0,
});

const big = (id) => BigInt(id);
const idTime = (id) => Number((big(id) >> big(22)) + big(DISCORD_EPOCH));

function extremes(messages) {
  let min = null;
  let max = null;
  for (const m of messages) {
    const v = big(m.id);
    if (min === null || v < min) min = v;
    if (max === null || v > max) max = v;
  }
  return { min: min.toString(), max: max.toString() };
}

/** Compact form of a media item: short keys, no links (they expire). */
export function toEntry(item) {
  const e = {
    i: item.id,
    m: item.messageId,
    k: item.kind === 'video' ? 'v' : 'i',
    f: item.filename,
  };
  if (item.partNo != null) {
    e.b = item.partBase;
    e.n = item.partNo;
    if (item.partTotal) e.t = item.partTotal;
    if (item.partStrong) e.s = 1;
  }
  if (item.width) e.w = item.width;
  if (item.height) e.h = item.height;
  if (item.caption) e.c = item.caption.slice(0, 120);
  return e;
}

/**
 * Brings one source up to date and keeps going back in time until its whole history is
 * indexed. Safe to stop at any moment (state is saved at every checkpoint) and to run
 * again later: it then only fetches what is new.
 * A source Discord refuses (no access, deleted thread) is marked `failed`, not retried now.
 */
export async function syncSource(source, startState, deps) {
  const st = { ...startState };
  const pending = [];
  let pages = 0;

  const flush = async () => {
    if (pending.length) {
      await deps.store.appendSegment(source.id, st.seq, pending);
      st.seq += 1;
      st.count += pending.length;
      pending.length = 0;
    }
    await deps.store.saveState(source.id, st);
    deps.onProgress?.(source.id, st);
  };
  const take = (messages) => {
    for (const item of deps.extract(messages, source)) pending.push(toEntry(item));
  };
  const tick = async () => {
    pages += 1;
    if (pages % FLUSH_EVERY === 0) await flush();
  };

  try {
    delete st.failed;
    if (st.newest === null) {
      // First run: the latest page first, so recent uploads are searchable right away.
      const first = await deps.fetchPage(source.id, {});
      if (first.length) {
        const { min, max } = extremes(first);
        st.newest = max;
        st.oldest = min;
        take(first);
      }
      if (first.length < PAGE) st.done = true;
      await flush();
    } else {
      // Later runs: everything posted since the last one.
      let cursor = st.newest;
      for (;;) {
        if (deps.shouldStop()) {
          await flush();
          return st;
        }
        const page = await deps.fetchPage(source.id, { after: cursor });
        if (!page.length) break;
        take(page);
        cursor = extremes(page).max;
        st.newest = cursor;
        await tick();
        if (page.length < PAGE) break;
      }
      await flush();
    }

    // Then back in time until the beginning.
    while (!st.done) {
      if (deps.shouldStop()) {
        await flush();
        return st;
      }
      const page = await deps.fetchPage(source.id, { before: st.oldest });
      if (!page.length) {
        st.done = true;
        break;
      }
      take(page);
      st.oldest = extremes(page).min;
      await tick();
      if (page.length < PAGE) st.done = true;
    }
    st.checked = Date.now();
    await flush();
  } catch (e) {
    if (e?.status === 403 || e?.status === 404) {
      st.failed = e.status;
      st.done = true;
      await flush().catch(() => {});
      return st;
    }
    await flush().catch(() => {});
    throw e;
  }
  return st;
}

/**
 * Overall progress of `sources` given their saved states.
 * Discord does not tell how many messages a channel has, so a source's progress is the
 * stretch of time already covered, from its newest message back to the day it was created.
 * The channels together count for 60% of the bar and the threads together for 40% (all of
 * it when there is only one kind), so hundreds of small threads cannot drown the channels.
 * It is an estimate, but it only ever moves forward and ends at exactly 100%.
 */
export function computeProgress(sources, states) {
  const channels = sources.filter((s) => !s.parentId).length;
  const threads = sources.length - channels;
  const channelShare = threads ? (channels ? 0.6 : 0) : 1;
  const threadShare = channels ? (threads ? 0.4 : 0) : 1;
  let done = 0;
  let items = 0;
  let finished = 0;
  for (const source of sources) {
    const st = states[source.id];
    const w = source.parentId ? threadShare / threads : channelShare / channels;
    let fraction = 0;
    if (st) {
      items += st.count || 0;
      if (st.done) {
        fraction = 1;
        finished += 1;
      } else if (st.newest && st.oldest) {
        const born = idTime(source.id);
        const span = Math.max(1, idTime(st.newest) - born);
        fraction = Math.min(1, Math.max(0, (idTime(st.newest) - idTime(st.oldest)) / span));
      }
    }
    done += w * fraction;
  }
  return {
    fraction: sources.length ? done : 1,
    items,
    finished,
    total: sources.length,
    pending: finished < sources.length,
  };
}

/** Entries of every saved segment, newest segment last, one entry per media item. */
export function mergeSegments(segments) {
  const byId = new Map();
  for (const seg of segments) for (const e of seg) byId.set(e.i, e);
  return [...byId.values()];
}

/**
 * True when the sync already holds the message `messageId` of a source whose state is `st`:
 * a finished sync covers everything up to its newest message, an unfinished one only the
 * stretch between its oldest and newest message. Anything else is a gap worth noting.
 */
export function isCovered(st, messageId) {
  if (!st?.newest) return false;
  const id = big(messageId);
  if (id > big(st.newest)) return false;
  return st.done || id >= big(st.oldest);
}

/**
 * Part entries of the video `base` whose numbers are not in `haveNumbers`, one per number,
 * in order, at most `cap` of them: the parts the live lookup around a message missed.
 */
export function missingParts(entries, base, haveNumbers, cap = 60) {
  const have = new Set(haveNumbers);
  const byNumber = new Map();
  for (const e of entries) {
    if (e.k !== 'v' || e.b !== base || e.n == null || have.has(e.n) || byNumber.has(e.n)) continue;
    byNumber.set(e.n, e);
  }
  return [...byNumber.values()].sort((a, b) => a.n - b.n).slice(0, cap);
}

/**
 * Every channel and thread to index: all the configured channels (a forum only through its
 * threads) with their threads. It must not depend on which channel the feed is showing,
 * or "all channels" would shrink to the one that was picked.
 */
export function buildCatalogSources(channels, threadsOf, isForum) {
  return channels.flatMap((ch) => [...(isForum(ch) ? [] : [ch]), ...(threadsOf(ch.id) || [])]);
}
