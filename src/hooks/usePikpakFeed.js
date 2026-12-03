import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import {
  FolderScanner,
  PikPakClient,
  randomDeviceId,
  streamUrlOf,
  toFeedItem,
} from '../utils/pikpak';
import { pikpakCrypto } from '../utils/pikpakCrypto';

const CONFIG_KEY = '@offreel_pikpak_config';
const HIDDEN_KEY = '@offreel_pikpak_hidden';
const SECURE = {
  cred: 'offreel_pikpak_cred',
  device: 'offreel_pikpak_device',
  access: 'offreel_pikpak_access',
  refresh: 'offreel_pikpak_refresh',
  uid: 'offreel_pikpak_uid',
};

// PikPak download links are signed and expire; refetch after a few hours.
const STALE_AFTER_MS = 3 * 60 * 60 * 1000;
const MAX_HIDDEN = 3000;
const BATCH_TARGET = 12;

const DEFAULT_CONFIG = { folderId: '', folderName: 'Semua file', recursive: true, shuffle: true };

const shuffleInPlace = (list) => {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};

export function usePikpakFeed(enabled) {
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [ready, setReady] = useState(false);
  const [username, setUsername] = useState('');
  const [loggedIn, setLoggedIn] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState(null);
  const [fetchedOnce, setFetchedOnce] = useState(false);
  const [feedVersion, setFeedVersion] = useState(0);

  const client = useRef(null);
  const scanner = useRef(null);
  const hidden = useRef(new Set());
  const lastFetch = useRef(0);
  const busy = useRef(false);
  const generation = useRef(0);

  // ---- Boot: restore config, hidden list, credentials and tokens ----------
  useEffect(() => {
    (async () => {
      try {
        const [rawConfig, rawHidden, rawCred, device, access, refresh, uid] = await Promise.all([
          AsyncStorage.getItem(CONFIG_KEY),
          AsyncStorage.getItem(HIDDEN_KEY),
          SecureStore.getItemAsync(SECURE.cred).catch(() => null),
          SecureStore.getItemAsync(SECURE.device).catch(() => null),
          SecureStore.getItemAsync(SECURE.access).catch(() => null),
          SecureStore.getItemAsync(SECURE.refresh).catch(() => null),
          SecureStore.getItemAsync(SECURE.uid).catch(() => null),
        ]);
        if (rawConfig) setConfig({ ...DEFAULT_CONFIG, ...JSON.parse(rawConfig) });
        if (rawHidden) hidden.current = new Set(JSON.parse(rawHidden));

        let deviceId = device;
        if (!deviceId) {
          deviceId = randomDeviceId();
          await SecureStore.setItemAsync(SECURE.device, deviceId).catch(() => {});
        }
        const credentials = rawCred ? JSON.parse(rawCred) : null;
        client.current = new PikPakClient({
          crypto: pikpakCrypto,
          deviceId,
          credentials,
          session:
            access && refresh ? { accessToken: access, refreshToken: refresh, userId: uid } : null,
          onSession: (s) => {
            SecureStore.setItemAsync(SECURE.access, s.accessToken || '').catch(() => {});
            SecureStore.setItemAsync(SECURE.refresh, s.refreshToken || '').catch(() => {});
            SecureStore.setItemAsync(SECURE.uid, s.userId || '').catch(() => {});
          },
        });
        setUsername(credentials?.username || '');
        setLoggedIn(Boolean(credentials) || Boolean(access && refresh));
      } catch (e) {
        console.warn('PikPak restore failed:', e);
      } finally {
        setReady(true);
      }
    })();
  }, []);

  // ---- Fetching -------------------------------------------------------------
  const load = useCallback(
    async ({ reset = false } = {}) => {
      if (!client.current || !loggedIn) return;
      if (busy.current && !reset) return;
      if (!reset && !scanner.current?.hasMore) return;

      const gen = reset ? ++generation.current : generation.current;
      busy.current = true;
      if (reset) {
        scanner.current = new FolderScanner(client.current, {
          folderId: config.folderId,
          folderName: config.folderName,
          recursive: config.recursive,
          shuffle: config.shuffle,
        });
        setLoading(true);
        setError(null);
      } else {
        setLoadingMore(true);
      }

      try {
        const batch = [];
        // A folder can hold many non-video files; keep scanning (bounded) until a video shows up.
        for (let round = 0; round < 3 && batch.length === 0 && scanner.current.hasMore; round++) {
          const found = await scanner.current.nextBatch({ minItems: BATCH_TARGET });
          if (gen !== generation.current) return;
          batch.push(...found.filter((it) => !hidden.current.has(it.id)));
        }
        if (config.shuffle) shuffleInPlace(batch);

        setItems((prev) => {
          if (reset) return batch;
          const known = new Set(prev.map((p) => p.id));
          return [...prev, ...batch.filter((b) => !known.has(b.id))];
        });
        setHasMore(scanner.current.hasMore);
        if (reset) {
          lastFetch.current = Date.now();
          setFeedVersion((v) => v + 1);
        }
      } catch (e) {
        if (gen === generation.current) {
          setError(e.message || String(e));
          if (e.kind === 'auth') setLoggedIn(false);
        }
      } finally {
        if (gen === generation.current) {
          busy.current = false;
          setLoading(false);
          setLoadingMore(false);
          if (reset) setFetchedOnce(true);
        }
      }
    },
    [loggedIn, config.folderId, config.folderName, config.recursive, config.shuffle]
  );

  // Reload whenever the source changes (folder, login state, options).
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

  const onMediaError = useCallback(() => {
    if (Date.now() - lastFetch.current > 30 * 60 * 1000) load({ reset: true });
  }, [load]);

  // ---- Account & settings -----------------------------------------------------
  const login = async (user, password) => {
    if (!client.current) throw new Error('Aplikasi belum siap, coba lagi.');
    await client.current.login(user, password);
    await SecureStore.setItemAsync(
      SECURE.cred,
      JSON.stringify({ username: user.trim(), password })
    );
    setUsername(user.trim());
    setLoggedIn(true);
  };

  const logout = async () => {
    await Promise.all(
      [SECURE.cred, SECURE.access, SECURE.refresh, SECURE.uid].map((k) =>
        SecureStore.deleteItemAsync(k).catch(() => {})
      )
    );
    if (client.current) {
      client.current.session = null;
      client.current.credentials = null;
    }
    generation.current++;
    setItems([]);
    setUsername('');
    setLoggedIn(false);
  };

  /** Sub-folders of a folder, for the picker. */
  const browseFolders = (parentId, pageToken) =>
    client.current.listFiles({ parentId, pageToken, folders: true, limit: 100 });

  /** Fresh playable item for a saved PikPak file (collections). */
  const resolveFile = useCallback(async (rec) => {
    if (!client.current || !rec.pikpakId) return null;
    const file = await client.current.fileDetails(rec.pikpakId);
    const url = streamUrlOf(file);
    return url ? toFeedItem(file, url, rec.channelName) : null;
  }, []);

  const saveSettings = async (next) => {
    const merged = { ...config, ...next };
    setConfig(merged);
    await AsyncStorage.setItem(CONFIG_KEY, JSON.stringify(merged));
  };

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
    username,
    loggedIn,
    config,
    items,
    loading: loading || (enabled && (!ready || (!fetchedOnce && loggedIn))),
    loadingMore,
    hasMore,
    feedVersion,
    error,
    isConfigured: loggedIn,
    hiddenCount: hidden.current.size,
    loadMore,
    refresh,
    onMediaError,
    login,
    logout,
    browseFolders,
    resolveFile,
    saveSettings,
    hideItem,
    clearHidden,
  };
}
