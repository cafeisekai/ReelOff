import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';

import { effectiveFolders, isLocalId, localIdsIn, rowToItem, signature } from './localItems.js';
import { askMediaAccess, hasMediaAccess } from './mediaAccess';
import { usePrefs } from '../../data/PrefsProvider';
import { mergeOrder } from '../../data/cloudData';
import Files from '../../data/files';
import { useCollections } from '../../data/useCollections';
import { toast } from '../../ui/toast';
import { loadRoot } from '../downloads/downloadSettings';

// Media di HP. Baru dibaca bila perlu (tab Lokal dibuka, atau ada media lokal di koleksi),
// dan tidak pernah meminta izin tanpa diketuk.
const HIDDEN_KEY = '@reeloff_local_hidden';
const LocalContext = createContext(null);

const NONE = { items: [], extra: [], folders: [], order: [], version: 0 };

export function LocalProvider({ children }) {
  const { prefs } = usePrefs();
  const { collections } = useCollections();
  const [wanted, setWanted] = useState(false);
  const [status, setStatus] = useState('loading'); // 'permission' | 'loading' | 'ready'
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(NONE);
  const [hidden, setHidden] = useState(() => new Set());

  const chosen = prefs.localFolders;
  const referenced = useMemo(() => localIdsIn(collections), [collections]);
  // Nilai terbaru untuk load(), supaya fungsinya tidak berganti-ganti.
  const latest = useRef({});
  latest.current.chosen = chosen;
  latest.current.referenced = referenced;
  const busy = useRef(false);
  const again = useRef(null);
  const searched = useRef(new Set());
  const reading = useRef(); // pilihan folder yang sedang dibaca

  useEffect(() => {
    AsyncStorage.getItem(HIDDEN_KEY)
      .then((raw) => raw && setHidden((now) => new Set([...JSON.parse(raw), ...now])))
      .catch(() => {});
  }, []);

  const load = useCallback(async (shuffle = false) => {
    if (busy.current) {
      again.current = !!again.current?.shuffle || shuffle ? { shuffle: true } : {};
      return;
    }
    busy.current = true;
    reading.current = latest.current.chosen;
    setLoading(true);
    try {
      if (!(await hasMediaAccess())) {
        setData(NONE);
        setStatus('permission');
        return;
      }
      setStatus((s) => (s === 'ready' ? s : 'loading'));
      const folders = effectiveFolders(latest.current.chosen, await loadRoot());
      const query = async (paths) =>
        paths.length && Files?.queryMedia ? (await Files.queryMedia(paths)).map(rowToItem) : [];
      const items = await query(folders);
      // Media di koleksi yang foldernya sudah dilepas tetap bisa dibuka.
      const found = new Set(items.map((it) => it.id));
      const lost = new Set(latest.current.referenced.filter((id) => !found.has(id)));
      searched.current = new Set(latest.current.referenced);
      const extra = lost.size ? (await query(['/storage'])).filter((it) => lost.has(it.id)) : [];

      setData((prev) => {
        const moved = prev.folders.join('\n') !== folders.join('\n');
        const fresh = shuffle || moved;
        if (
          !fresh &&
          signature(items) === signature(prev.items) &&
          signature(extra) === signature(prev.extra)
        ) {
          return prev;
        }
        const ids = items.map((it) => it.id);
        return {
          items,
          extra,
          folders,
          order: mergeOrder(fresh ? [] : prev.order, ids),
          version: prev.version + (fresh ? 1 : 0),
        };
      });
      setStatus('ready');
    } catch (_) {
      setStatus('ready');
      toast('Media di HP tidak bisa dibaca.');
    } finally {
      busy.current = false;
      setLoading(false);
      const next = again.current;
      again.current = null;
      if (next) load(next.shuffle);
    }
  }, []);

  // Pertama kali dibutuhkan, dan setiap folder pilihan berubah.
  useEffect(() => {
    if (wanted && !(busy.current && reading.current === chosen)) load();
  }, [wanted, chosen, load]);

  // Ada media lokal di koleksi: daftar perlu dibaca.
  useEffect(() => {
    if (!referenced.length) return;
    if (!wanted) setWanted(true);
    else if (status === 'ready' && referenced.some((id) => !searched.current.has(id))) load();
  }, [referenced, wanted, status, load]);

  useEffect(() => {
    if (!wanted) return undefined;
    const sub = AppState.addEventListener('change', (state) => state === 'active' && load());
    return () => sub.remove();
  }, [wanted, load]);

  const byId = useMemo(
    () => new Map([...data.extra, ...data.items].map((it) => [it.id, it])),
    [data.items, data.extra]
  );

  const items = useMemo(() => {
    const own = new Map(data.items.map((it) => [it.id, it]));
    return data.order.filter((id) => own.has(id) && !hidden.has(id)).map((id) => own.get(id));
  }, [data.items, data.order, hidden]);

  const itemById = useCallback(
    (id) => {
      const item = byId.get(id);
      // Dipanggil saat menggambar (riwayat, koleksi): pemuatan dimulai sesudahnya.
      if (!item && !wanted && isLocalId(id)) Promise.resolve().then(() => setWanted(true));
      return item || null;
    },
    [byId, wanted]
  );

  const refresh = useCallback(
    (shuffle = false) => {
      setWanted(true);
      return load(shuffle);
    },
    [load]
  );

  const requestPermission = useCallback(async () => {
    await askMediaAccess();
    await refresh();
  }, [refresh]);

  // Hanya disembunyikan dari aplikasi; file di HP tidak disentuh.
  const hideItem = useCallback((id) => {
    setHidden((prev) => {
      const next = new Set(prev).add(id);
      AsyncStorage.setItem(HIDDEN_KEY, JSON.stringify([...next])).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      status,
      loading,
      items,
      feedVersion: data.version,
      folders: data.folders,
      hidden,
      itemById,
      refresh,
      requestPermission,
      hideItem,
    }),
    [
      status,
      loading,
      items,
      data.version,
      data.folders,
      hidden,
      itemById,
      refresh,
      requestPermission,
      hideItem,
    ]
  );

  return createElement(LocalContext.Provider, { value }, children);
}

export const useLocal = () => useContext(LocalContext);
