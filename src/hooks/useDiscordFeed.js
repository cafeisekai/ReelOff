import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { getSeed } from '../config/seed';
import { buildCatalogSources, missingParts } from '../utils/catalog';
import { noteItem, shouldHidePart, whenReady } from '../utils/catalogIndex';
import { catalogStore } from '../utils/catalogStore';
import { expandRun, groupImageRuns, sortParts } from '../utils/playlist';
import {
  fetchChannelMedia,
  fetchRandomMediaFromSources,
  fetchSeriesParts,
  fetchThreads,
  getChannelInfo,
  getGuildName,
  isForumChannel,
  normalizeToken,
  pickSources,
  resolveEntries,
  resolveSavedDiscord,
  sourceOfRecord,
  shuffleInPlace,
} from '../utils/discord';

const CONFIG_KEY = '@offreel_discord_config';
const HIDDEN_KEY = '@offreel_discord_hidden';
const TOKEN_KEY = 'offreel_discord_bot_token';

// Discord CDN links are signed and expire after roughly 24h. Refetching the
// feed after a few hours keeps every link fresh.
const STALE_AFTER_MS = 6 * 60 * 60 * 1000;
const MAX_HIDDEN = 3000;
const BATCH_TARGET = 15;
const PARTS_TTL_MS = 30 * 60 * 1000;

export const INTENT_NOTICE =
  'Pesan di channel ini terbaca kosong. Biasanya karena "Message Content Intent" belum diaktifkan di Discord Developer Portal → Bot.';

const DEFAULT_CONFIG = {
  channels: [],
  activeChannelId: null,
  // Thread filter for the active channel: null = default, MAIN_ONLY, or a thread id.
  activeThreadId: null,
  shuffle: true,
  includeThreads: false,
  // Split uploads ("part 1", "part 2"...): play the next part when one ends.
  autoNextPart: true,
  // Of a split video only its first part shows in the feed; the Playlist chip opens the rest.
  hideExtraParts: true,
};
// Ordered mode with many threads: read this many sources per round, not all at once.
const ORDERED_SOURCES_PER_ROUND = 4;

export function useDiscordFeed(enabled) {
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [token, setToken] = useState('');
  const [ready, setReady] = useState(false);
  // True after a first launch filled the built-in sources (the app then opens on Discord).
  const [justSeeded, setJustSeeded] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [fetchedOnce, setFetchedOnce] = useState(false);
  const [feedVersion, setFeedVersion] = useState(0);
  // Threads of every channel that was read, for the thread drop-down: { [channelId]: [{ id, name }] }.
  const [threadMap, setThreadMap] = useState({});
  // Every channel and thread of the configured channels: what the local catalog indexes.
  const [catalogSources, setCatalogSources] = useState([]);

  const hidden = useRef(new Set());
  const cursors = useRef({});
  // Shuffle mode: what was already shown this session, and how many loads in a row found nothing new.
  const seenIds = useRef(new Set());
  // Sources whose newest messages were already read (see fetchRandomMediaFromSources).
  const latestSeen = useRef(new Set());
  // Pictures that already sit inside a carousel, so a later batch does not show them again.
  const inCarousel = useRef(new Set());
  const emptyStreak = useRef(0);
  const lastFetch = useRef(0);
  const busy = useRef(false);
  const generation = useRef(0);
  // Channel + threads that are actually read (rebuilt on every full reload).
  const sources = useRef([]);

  // ---- Boot: restore config, token and hidden list -------------------------
  useEffect(() => {
    (async () => {
      try {
        const [rawConfig, rawHidden, savedToken] = await Promise.all([
          AsyncStorage.getItem(CONFIG_KEY),
          AsyncStorage.getItem(HIDDEN_KEY),
          SecureStore.getItemAsync(TOKEN_KEY).catch(() => null),
        ]);
        if (rawConfig) setConfig({ ...DEFAULT_CONFIG, ...JSON.parse(rawConfig) });
        if (rawHidden) hidden.current = new Set(JSON.parse(rawHidden));
        if (savedToken) setToken(savedToken);

        // First launch of a fresh install: fill in the built-in sources. Only when nothing
        // is saved yet, so whatever the user changes or deletes later stays that way.
        const seed = getSeed();
        if (!rawConfig && !savedToken && seed.token && seed.channelIds.length) {
          const resolved = await Promise.all(
            seed.channelIds.map((id) => getChannelInfo(seed.token, id).catch(() => null))
          );
          const channels = resolved.filter(Boolean);
          // Offline or token rejected: save nothing, so the next launch tries again.
          if (channels.length) {
            const next = { ...DEFAULT_CONFIG, channels };
            await SecureStore.setItemAsync(TOKEN_KEY, seed.token);
            await AsyncStorage.setItem(CONFIG_KEY, JSON.stringify(next));
            setToken(seed.token);
            setConfig(next);
            setJustSeeded(true);
          }
        }
      } catch (e) {
        console.warn('Discord config restore failed:', e);
      } finally {
        setReady(true);
      }
    })();
  }, []);

  // Channels saved before server names existed: fill the name in once ("@Server #channel").
  useEffect(() => {
    if (!ready || !token) return;
    const missing = config.channels.filter((c) => !c.guildName && c.guildId && c.guildId !== '@me');
    if (!missing.length) return;
    (async () => {
      const names = {};
      for (const g of new Set(missing.map((c) => c.guildId))) {
        names[g] = await getGuildName(token, g);
      }
      if (!Object.values(names).some(Boolean)) return;
      setConfig((prev) => {
        const next = {
          ...prev,
          channels: prev.channels.map((c) =>
            c.guildName || !names[c.guildId] ? c : { ...c, guildName: names[c.guildId] }
          ),
        };
        AsyncStorage.setItem(CONFIG_KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });
    })();
  }, [ready, token, config.channels]);

  const targets = useMemo(() => {
    if (!config.channels.length) return [];
    const active = config.channels.find((c) => c.id === config.activeChannelId);
    return active ? [active] : config.channels;
  }, [config.channels, config.activeChannelId]);

  // ---- Catalog sources ------------------------------------------------------
  // Every channel and thread of ALL configured channels, whichever one the feed is showing
  // (`targets` shrinks to the picked channel, and the catalog and search must not).
  const threadCache = useRef(new Map()); // channelId -> its threads, for this session
  const channelsKey = config.channels.map((c) => c.id).join(',');
  useEffect(() => {
    if (!enabled || !ready || !token || !config.channels.length) return undefined;
    let alive = true;
    (async () => {
      for (const ch of config.channels) {
        if (threadCache.current.has(ch.id)) continue;
        try {
          threadCache.current.set(ch.id, await fetchThreads(token, ch));
        } catch (_) {
          /* try again next time: this channel is indexed without its threads for now */
        }
      }
      if (alive) {
        setCatalogSources(
          buildCatalogSources(config.channels, (id) => threadCache.current.get(id), isForumChannel)
        );
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ready, token, channelsKey]);

  // ---- Fetching -------------------------------------------------------------
  const load = useCallback(
    async ({ reset = false } = {}) => {
      if (!token || targets.length === 0) return;
      if (busy.current && !reset) return;

      const gen = reset ? ++generation.current : generation.current;
      busy.current = true;
      if (reset) {
        cursors.current = {};
        seenIds.current = new Set();
        latestSeen.current = new Set();
        inCarousel.current = new Set();
        emptyStreak.current = 0;
        setLoading(true);
        setError(null);
        setNotice(null);
        try {
          const found = await Promise.all(
            targets.map(async (ch) => ({ ch, threads: await fetchThreads(token, ch) }))
          );
          if (gen !== generation.current) return;
          // A thread filter only makes sense while exactly one channel is read.
          const threadId = targets.length === 1 ? config.activeThreadId : null;
          sources.current = found.map(({ ch, threads }) => ({
            channel: ch,
            list: pickSources(ch, threads, { includeThreads: config.includeThreads, threadId }),
          }));
          setThreadMap(
            Object.fromEntries(
              found.map(({ ch, threads }) => [
                ch.id,
                threads.map((t) => ({ id: t.id, name: t.name })),
              ])
            )
          );
        } catch (e) {
          sources.current = targets.map((ch) => ({ channel: ch, list: [ch] }));
        }
      } else {
        setLoadingMore(true);
      }

      try {
        let batch = [];
        let suspectIntent = false;

        // Text-heavy channels can have hundreds of messages without media; keep
        // trying (bounded) until something playable shows up.
        for (let round = 0; round < 3 && batch.length === 0; round++) {
          if (config.shuffle) {
            // Random mode: sample random moments of the channel's whole history.
            const groups = sources.current.filter((g) => g.list.length);
            const perChannel = Math.max(6, Math.ceil(BATCH_TARGET / Math.max(1, groups.length)));
            const results = await Promise.all(
              groups.map((g) =>
                fetchRandomMediaFromSources(token, g.list, {
                  minItems: perChannel,
                  maxAttempts: g.list.length > 1 ? 9 : 6,
                  latestSeen: latestSeen.current,
                })
              )
            );
            if (gen !== generation.current) return;
            results.forEach((r) => {
              suspectIntent = suspectIntent || r.suspectIntent;
              batch.push(...r.items);
            });
            batch = batch.filter((it) => !hidden.current.has(it.id) && !seenIds.current.has(it.id));
            continue;
          }

          const flat = sources.current.flatMap((g) => g.list);
          const open = flat
            .filter((src) => cursors.current[src.id]?.hasMore !== false)
            .slice(0, ORDERED_SOURCES_PER_ROUND);
          if (!open.length) break;
          const perChannel = Math.max(6, Math.ceil(BATCH_TARGET / open.length));

          const results = await Promise.all(
            open.map((src) =>
              fetchChannelMedia(token, src, {
                before: cursors.current[src.id]?.cursor,
                minItems: perChannel,
                maxPages: src.parentId ? 2 : 5,
              })
            )
          );
          if (gen !== generation.current) return;

          results.forEach((r, i) => {
            cursors.current[open[i].id] = { cursor: r.cursor, hasMore: r.hasMore };
            suspectIntent = suspectIntent || r.suspectIntent;
            batch.push(...r.items);
          });
          batch = batch.filter((it) => !hidden.current.has(it.id));
        }

        // Numbered pictures (pic-001, pic-002, ...) become one swipeable carousel item.
        batch = groupImageRuns(batch.filter((it) => !inCarousel.current.has(it.id)));
        batch.forEach((it) => it.images?.forEach((im) => inCarousel.current.add(im.id)));

        // Split videos: keep only the first part. The index is read from the catalog in the
        // background; wait for it briefly so the very first batch is already filtered.
        batch.forEach(noteItem);
        if (config.hideExtraParts !== false) {
          await whenReady(1500);
          batch = batch.filter((it) => !shouldHidePart(it));
        }

        if (config.shuffle) shuffleInPlace(batch);
        else batch.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));

        setItems((prev) => {
          if (reset) return batch;
          const known = new Set(prev.map((p) => p.id));
          return [...prev, ...batch.filter((b) => !known.has(b.id))];
        });
        if (config.shuffle) {
          batch.forEach((it) => seenIds.current.add(it.id));
          emptyStreak.current = batch.length ? 0 : emptyStreak.current + 1;
          // Random mode never "reaches the end"; stop only when several samples in a row
          // brought nothing new (a small channel that has been fully shown).
          setHasMore(emptyStreak.current < 3);
        } else {
          setHasMore(
            sources.current.some((g) =>
              g.list.some((src) => cursors.current[src.id]?.hasMore !== false)
            )
          );
        }
        if (suspectIntent) setNotice(INTENT_NOTICE);
        if (reset) {
          lastFetch.current = Date.now();
          setFeedVersion((v) => v + 1);
        }
      } catch (e) {
        if (gen === generation.current) setError(e.message || String(e));
      } finally {
        if (gen === generation.current) {
          busy.current = false;
          setLoading(false);
          setLoadingMore(false);
          if (reset) setFetchedOnce(true);
        }
      }
    },
    [
      token,
      targets,
      config.shuffle,
      config.includeThreads,
      config.activeThreadId,
      config.hideExtraParts,
    ]
  );

  // Reload whenever the source changes (channel, token, shuffle).
  useEffect(() => {
    if (enabled && ready) load({ reset: true });
  }, [enabled, ready, load]);

  // Refresh signed links when returning to the app after a long break.
  useEffect(() => {
    if (!enabled) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - lastFetch.current > STALE_AFTER_MS) {
        load({ reset: true });
      }
    });
    return () => sub.remove();
  }, [enabled, load]);

  const loadMore = useCallback(() => {
    if (hasMore && !loading) load();
  }, [hasMore, loading, load]);

  const refresh = useCallback(() => load({ reset: true }), [load]);

  /** Called by the player when a link fails; refreshes if links may have expired. */
  const onMediaError = useCallback(() => {
    if (Date.now() - lastFetch.current > 60 * 60 * 1000) load({ reset: true });
  }, [load]);

  // ---- Settings -------------------------------------------------------------
  const persistConfig = async (next) => {
    setConfig(next);
    await AsyncStorage.setItem(CONFIG_KEY, JSON.stringify(next));
  };

  const saveSettings = async ({
    token: nextToken,
    channels,
    shuffle,
    includeThreads,
    autoNextPart,
    hideExtraParts,
  }) => {
    const clean = normalizeToken(nextToken);
    if (clean !== token) {
      if (clean) await SecureStore.setItemAsync(TOKEN_KEY, clean);
      else await SecureStore.deleteItemAsync(TOKEN_KEY);
      setToken(clean);
    }
    const stillThere = channels.some((c) => c.id === config.activeChannelId);
    await persistConfig({
      ...config,
      channels,
      shuffle,
      includeThreads: Boolean(includeThreads),
      autoNextPart: autoNextPart !== false,
      hideExtraParts: hideExtraParts !== false,
      activeChannelId: stillThere ? config.activeChannelId : null,
      activeThreadId: stillThere ? config.activeThreadId : null,
    });
  };

  const selectChannel = async (channelId) => {
    if (channelId === config.activeChannelId) return;
    setItems([]);
    setLoading(true);
    await persistConfig({ ...config, activeChannelId: channelId, activeThreadId: null });
  };

  /** Picks a thread (or the "all" / "main only" filters) of one channel; switches to that channel. */
  const selectThread = async (channelId, threadId) => {
    const next = threadId || null;
    if (channelId === config.activeChannelId && next === (config.activeThreadId || null)) return;
    setItems([]);
    setLoading(true);
    await persistConfig({ ...config, activeChannelId: channelId, activeThreadId: next });
  };

  // ---- Playlists (split uploads) -------------------------------------------
  const partsCache = useRef(new Map());
  /** All parts of the video `asset` belongs to, in order. Cached for a while per video. */
  const fetchParts = useCallback(
    async (asset) => {
      const key = `${asset.channelId}|${asset.partBase}`;
      const hit = partsCache.current.get(key);
      if (hit && Date.now() - hit.at < PARTS_TTL_MS) return hit.parts;
      let parts = await fetchSeriesParts(token, asset);
      // The lookup around the message can miss parts that were posted far apart; the local
      // catalog knows every part of this video, so fetch the ones that are missing.
      try {
        const entries = await catalogStore.loadEntries(asset.channelId);
        const absent = missingParts(
          entries,
          asset.partBase,
          parts.map((p) => p.partNo)
        );
        for (const entry of absent) {
          const item = await resolveSavedDiscord(token, {
            ...asset,
            messageId: entry.m,
            key: entry.i,
          }).catch(() => null);
          if (item) parts.push(item);
        }
        if (absent.length) parts = sortParts(parts, asset.partBase);
      } catch (_) {
        /* no catalog yet: the parts found around the message are all we have */
      }
      partsCache.current.set(key, { at: Date.now(), parts });
      return parts;
    },
    [token]
  );

  // ---- Albums (numbered pictures) -------------------------------------------
  const albumCache = useRef(new Map());
  /**
   * The full picture list of a carousel: a feed batch can end in the middle of a set, so the
   * catalog is asked for the other pictures of the run and they are fetched. Returns the
   * complete list, or null when nothing is missing.
   */
  const completeAlbum = useCallback(
    async (asset) => {
      if (!asset.images || !asset.partBase) return null;
      if (albumCache.current.has(asset.id)) return albumCache.current.get(asset.id);
      let result = null;
      try {
        const entries = (await catalogStore.loadEntries(asset.channelId)).filter(
          (e) => e.k === 'i' && e.b === asset.partBase
        );
        const have = new Set(asset.images.map((im) => im.id));
        const missing = expandRun(
          asset.images.map((im) => im.partNo),
          entries
        )
          .filter((e) => !have.has(e.i))
          .slice(0, 60);
        if (missing.length) {
          const items = await resolveEntries(token, sourceOfRecord(asset), missing);
          const more = items.map((im) => ({
            id: im.id,
            uri: im.uri,
            posterUri: im.posterUri,
            thumbUri: im.thumbUri,
            width: im.width,
            height: im.height,
            size: im.size,
            filename: im.filename,
            messageId: im.messageId,
            partNo: im.partNo,
          }));
          if (more.length) {
            result = [...asset.images, ...more].sort((a, b) => a.partNo - b.partNo);
            // Later batches must not show these pictures again on their own.
            result.forEach((im) => inCarousel.current.add(im.id));
            // The item itself now holds the whole album, so liking it saves every picture and
            // it shows complete again when the row is rebuilt while scrolling.
            asset.images = result;
          }
        }
      } catch (_) {
        result = null; // keep the pictures that are already there
      }
      albumCache.current.set(asset.id, result);
      return result;
    },
    [token]
  );

  const hideItem = async (id) => {
    hidden.current.add(id);
    setItems((prev) => prev.filter((it) => it.id !== id));
    const list = [...hidden.current].slice(-MAX_HIDDEN);
    hidden.current = new Set(list);
    await AsyncStorage.setItem(HIDDEN_KEY, JSON.stringify(list)).catch(() => {});
  };

  const clearHidden = async () => {
    hidden.current = new Set();
    await AsyncStorage.removeItem(HIDDEN_KEY);
    load({ reset: true });
  };

  return {
    ready,
    justSeeded,
    token,
    config,
    items,
    loading:
      loading ||
      (enabled && (!ready || (!fetchedOnce && Boolean(token) && config.channels.length > 0))),
    loadingMore,
    hasMore,
    feedVersion,
    error,
    notice,
    isConfigured: Boolean(token) && config.channels.length > 0,
    hiddenCount: hidden.current.size,
    loadMore,
    refresh,
    onMediaError,
    saveSettings,
    threadMap,
    catalogSources,
    fetchParts,
    completeAlbum,
    selectChannel,
    selectThread,
    hideItem,
    clearHidden,
  };
}
