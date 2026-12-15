import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { computeProgress, emptyState, isCovered, syncSource, toEntry } from '../utils/catalog';
import { catalogStore } from '../utils/catalogStore';
import { build as buildSeriesIndex, noteItem } from '../utils/catalogIndex';
import { extractMedia, fetchMessagesPage } from '../utils/discord';

const REQUEST_GAP_MS = 220; // about 4 requests a second: gentle on Discord and on the feed
const START_DELAY_MS = 4000; // let the feed load first
const RERUN_AFTER_MS = 10 * 60 * 1000;
// A finished thread is only looked at again after this long (old threads rarely change).
const THREAD_RECHECK_MS = 6 * 60 * 60 * 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const INITIAL = {
  running: false,
  fraction: 0,
  items: 0,
  finished: 0,
  total: 0,
  pending: false,
  error: null,
};

/**
 * Indexes the Discord sources into the local catalog while the app is open: resumable,
 * paused when the app goes to the background, picked up again when it comes back.
 * `sources` are the channels and threads to index (see useDiscordFeed.catalogSources).
 */
export function useCatalog({ token, sources, enabled }) {
  const [state, setState] = useState(INITIAL);
  const running = useRef(false);
  const stop = useRef(false);
  const lastRun = useRef(0);
  const states = useRef({});
  const latest = useRef({ token, sources });
  latest.current = { token, sources };

  const publish = useCallback((extra = {}) => {
    const { sources: list } = latest.current;
    setState((prev) => ({ ...prev, ...computeProgress(list, states.current), ...extra }));
  }, []);

  const run = useCallback(async () => {
    const { token: tk, sources: list } = latest.current;
    if (running.current || !tk || !list.length) return;
    running.current = true;
    stop.current = false;
    lastRun.current = Date.now();

    // Load what is already indexed first, so a catalog that is complete does not flash a
    // "0%" indicator while it only checks for new uploads.
    for (const source of list) {
      if (!states.current[source.id]) {
        const saved = await catalogStore.loadState(source.id);
        if (saved) states.current[source.id] = saved;
      }
    }
    publish({ running: true, error: null });

    const deps = {
      fetchPage: async (id, params) => {
        await sleep(REQUEST_GAP_MS);
        return fetchMessagesPage(tk, id, params);
      },
      extract: (messages, source) => {
        const items = extractMedia(messages, source);
        items.forEach(noteItem); // keeps the series index current while syncing
        return items;
      },
      store: catalogStore,
      shouldStop: () => stop.current || AppState.currentState !== 'active',
      onProgress: (id, st) => {
        states.current[id] = st;
        publish();
      },
    };

    try {
      for (const source of list) {
        if (deps.shouldStop()) break;
        const saved = states.current[source.id] ?? (await catalogStore.loadState(source.id));
        if (
          saved?.done &&
          source.parentId &&
          Date.now() - (saved.checked || 0) < THREAD_RECHECK_MS
        ) {
          continue;
        }
        const result = await syncSource(source, saved ?? emptyState(source.id), deps);
        states.current[source.id] = result;
        publish();
      }
      publish({ running: false });
    } catch (e) {
      publish({ running: false, error: e?.message || String(e) });
    } finally {
      running.current = false;
    }
    // Channels or threads were added while this ran: go again for the new ones.
    const key = (l) => l.map((s) => s.id).join(',');
    if (!stop.current && key(latest.current.sources) !== key(list)) setTimeout(run, 500);
  }, [publish]);

  const sourcesKey = sources.map((s) => s.id).join(',');

  // The series index (how many parts each split video has) is read as soon as the sources
  // are known, well before the sync starts: the feed uses it to show only first parts.
  useEffect(() => {
    if (!enabled || !sources.length) return;
    buildSeriesIndex(sources, catalogStore.loadEntries).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, sourcesKey]);

  // Start a few seconds after the sources are known.
  useEffect(() => {
    if (!enabled || !token || !sources.length) return undefined;
    const timer = setTimeout(run, START_DELAY_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, token, sourcesKey, run]);

  // Pause in the background, pick up again (at most every few minutes) when back.
  useEffect(() => {
    if (!enabled) return undefined;
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') {
        stop.current = true;
        return;
      }
      const stale = Date.now() - lastRun.current > RERUN_AFTER_MS;
      if (
        !running.current &&
        (stale || computeProgress(latest.current.sources, states.current).pending)
      ) {
        run();
      }
    });
    return () => sub.remove();
  }, [enabled, run]);

  // Items the feed loaded that the sync has not reached yet (newer than its last pass, or
  // older than it has gone back): saved as they appear, with no extra request, so what you
  // have seen is findable at once. Entries inside the covered range are skipped.
  const noted = useRef(new Set());
  const noteBuffer = useRef(new Map()); // sourceId -> entries
  const noteTimer = useRef(null);
  const noteItems = useCallback((items) => {
    let queued = false;
    for (const item of items) {
      if (!item.messageId || item.images || noted.current.has(item.id)) continue;
      noted.current.add(item.id);
      if (isCovered(states.current[item.channelId], item.messageId)) continue;
      if (!noteBuffer.current.has(item.channelId)) noteBuffer.current.set(item.channelId, []);
      noteBuffer.current.get(item.channelId).push(toEntry(item));
      queued = true;
    }
    if (!queued || noteTimer.current) return;
    noteTimer.current = setTimeout(async () => {
      noteTimer.current = null;
      const batch = [...noteBuffer.current.entries()];
      noteBuffer.current.clear();
      for (const [sourceId, entries] of batch) {
        try {
          await catalogStore.addLive(sourceId, entries);
        } catch (_) {
          /* the catalog is a convenience: never bother the feed */
        }
      }
    }, 5000);
  }, []);

  /** Throws the catalog away and indexes everything again. */
  const reindex = useCallback(async () => {
    stop.current = true;
    while (running.current) await sleep(100);
    catalogStore.clearAll();
    states.current = {};
    noted.current = new Set();
    publish({ ...INITIAL });
    run();
  }, [publish, run]);

  return { ...state, visible: state.running && state.pending, reindex, noteItems };
}
