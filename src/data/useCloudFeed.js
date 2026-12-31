import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { fetchSyncPage } from './cloudApi';
import {
  emptyDb,
  feedIds,
  isAlbum,
  mergeOrder,
  putFirst,
  seriesOf,
  syncDb,
  toFeedItem,
} from './cloudData';
import { LOCK_TEXT } from './kunci';
import { keyVersion, loadKey, onKeyChange } from './kunciStore';
import { setOpener } from './network';
import { toast } from '../ui/toast';

const HIDDEN_KEY = '@reeloff_cloud_hidden';
// Media pertama untuk pembukaan aplikasi berikutnya. Dipilih sekarang supaya bisa disiapkan dulu.
const OPENER_KEY = '@reeloff_opener';
// 'missing' atau 'invalid' selama server menolak. Diingat supaya koleksi tidak terbuka lagi hanya
// karena aplikasi dibuka ulang tanpa internet.
const LOCK_KEY = '@reeloff_cloud_lock';
const RESYNC_AFTER_MS = 30 * 60 * 1000;
const dbFile = () => new File(Paths.document, 'reeloff-cloud.json');

async function loadDb() {
  try {
    const file = dbFile();
    if (!file.exists) return emptyDb();
    const saved = JSON.parse(await file.text());
    return saved?.v === 1 ? saved : emptyDb();
  } catch (_) {
    return emptyDb(); // rusak: unduh ulang
  }
}

function saveDb(db) {
  const file = dbFile();
  if (!file.exists) file.create();
  file.write(JSON.stringify(db));
}

export function useCloudFeed(enabled) {
  const [saved, setDb] = useState(null);
  const [locked, setLocked] = useState(null);
  const [hidden, setHidden] = useState(() => new Set());
  const [order, setOrder] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [feedVersion, setFeedVersion] = useState(0);
  const dbRef = useRef(null);
  const busy = useRef(false);
  const lastSync = useRef(0);
  const reshuffle = useRef(false);
  const opener = useRef(null); // pembuka sesi ini
  const [nextOpener, setNextOpener] = useState(null);
  const lock = useRef(null);
  // Selama terkunci, daftar yang tersimpan tetap ada tetapi tidak diberikan ke layar mana pun.
  const db = locked ? null : saved;

  const changeLock = useCallback((reason) => {
    if (lock.current === reason) return;
    lock.current = reason;
    setLocked(reason);
    (reason ? AsyncStorage.setItem(LOCK_KEY, reason) : AsyncStorage.removeItem(LOCK_KEY)).catch(
      () => {}
    );
  }, []);

  const sync = useCallback(
    async function run(shuffle = false) {
      if (busy.current || !dbRef.current) return;
      busy.current = true;
      setLoading(true);
      setError(null);
      const { key, version } = await loadKey();
      // Jawaban untuk kunci lama tidak berlaku bila kuncinya sudah diganti di tengah jalan.
      const current = () => version === keyVersion();
      try {
        const result = await syncDb(dbRef.current, (rev, id) => fetchSyncPage(rev, id, key));
        lastSync.current = Date.now();
        if (current()) changeLock(null);
        dbRef.current = result.db;
        if (result.changed) {
          saveDb(result.db);
          reshuffle.current = shuffle;
          setDb(result.db);
        } else if (shuffle) {
          // Tidak ada perubahan, jadi `db` tidak berganti: acak ulang di sini.
          setOrder((prev) => mergeOrder([], prev));
          setFeedVersion((v) => v + 1);
        }
        if (shuffle) toast(`Daftar diperbarui · ${Object.keys(result.db.media).length} media`);
      } catch (e) {
        setError(e?.message || String(e));
        if (e?.locked && current()) changeLock(e.locked);
        if (shuffle)
          toast(
            LOCK_TEXT[e?.locked]?.toast ||
              'Tidak bisa menyegarkan. Periksa internet lalu coba lagi.',
            true
          );
      } finally {
        busy.current = false;
        setLoading(false);
        if (!current()) run();
      }
    },
    [changeLock]
  );

  useEffect(
    () =>
      onKeyChange((has) => {
        // Kunci baru sudah diuji sebelum disimpan, jadi koleksi langsung dibuka.
        if (has) changeLock(null);
        else if (lock.current) changeLock('missing');
        lastSync.current = 0;
        sync();
      }),
    [sync, changeLock]
  );

  // Daftar yang tersimpan tampil dulu, lalu perubahan diambil.
  useEffect(() => {
    if (!enabled || dbRef.current) return;
    (async () => {
      const [stored, raw, first, reason] = await Promise.all([
        loadDb(),
        AsyncStorage.getItem(HIDDEN_KEY),
        AsyncStorage.getItem(OPENER_KEY),
        AsyncStorage.getItem(LOCK_KEY),
      ]);
      opener.current = first;
      if (raw) setHidden(new Set(JSON.parse(raw)));
      if (LOCK_TEXT[reason]) changeLock(reason);
      dbRef.current = stored;
      setDb(stored);
      sync();
    })();
  }, [enabled, sync, changeLock]);

  useEffect(() => {
    if (!enabled) return undefined;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - lastSync.current > RESYNC_AFTER_MS) sync();
    });
    return () => sub.remove();
  }, [enabled, sync]);

  const series = useMemo(() => (db ? seriesOf(db, hidden) : new Map()), [db, hidden]);

  useEffect(() => {
    if (!db) return;
    const fresh = reshuffle.current;
    reshuffle.current = false;
    setOrder((prev) => {
      const next = mergeOrder(fresh ? [] : prev, feedIds(db, series, hidden));
      return prev.length ? next : putFirst(next, opener.current);
    });
    if (fresh) setFeedVersion((v) => v + 1);
  }, [db, series, hidden]);

  const items = useMemo(
    () =>
      db
        ? order.filter((id) => db.media[id]).map((id) => toFeedItem(db, db.media[id], series))
        : [],
    [db, order, series]
  );

  // Urutannya acak, jadi yang mana pun boleh jadi pembuka berikutnya, asal bukan yang sekarang.
  useEffect(() => {
    if (nextOpener || order.length < 2) return;
    const id = order[1 + Math.floor(Math.random() * (order.length - 1))];
    setNextOpener(id);
    AsyncStorage.setItem(OPENER_KEY, id).catch(() => {});
  }, [order, nextOpener]);
  useEffect(() => {
    setOpener(db?.media[nextOpener] ? toFeedItem(db, db.media[nextOpener], series) : null);
  }, [db, series, nextOpener]);

  // Tombol segarkan: ambil perubahan, lalu acak ulang.
  const refresh = useCallback(() => sync(true), [sync]);

  const fetchParts = useCallback(
    async (asset) => (series.get(asset.partBase) || []).map((m) => toFeedItem(db, m, series)),
    [db, series]
  );

  // Untuk koleksi: rekaman hanya menyimpan id, itemnya disusun ulang dari daftar.
  const itemById = useCallback(
    (id) => (db?.media[id] ? toFeedItem(db, db.media[id], series) : null),
    [db, series]
  );

  const partCount = useCallback((asset) => series.get(asset.partBase)?.length ?? null, [series]);

  const hideItem = useCallback(
    async (id) => {
      // Album disembunyikan utuh; kalau hanya gambar pertamanya, sisanya muncul lagi.
      const parts = series.get(db?.media[id]?.series_id);
      const ids = isAlbum(parts) && parts[0].id === id ? parts.map((m) => m.id) : [id];
      setHidden((prev) => {
        const next = new Set([...prev, ...ids]);
        AsyncStorage.setItem(HIDDEN_KEY, JSON.stringify([...next])).catch(() => {});
        return next;
      });
    },
    [db, series]
  );

  return {
    items,
    loading: enabled && (loading || !saved),
    locked,
    loadingMore: false,
    error,
    notice: null,
    isConfigured: true,
    feedVersion,
    config: { shuffle: true },
    refresh,
    loadMore: undefined,
    onMediaError: undefined,
    hideItem,
    fetchParts,
    partCount,
    itemById,
    db,
    series,
    hidden,
  };
}
