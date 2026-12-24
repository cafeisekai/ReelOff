// Riwayat di memori dan di AsyncStorage. Hanya ditulis saat isinya berubah.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

import { HISTORY_KEY, addHistory, parseHistory, removeHistory } from '../../data/riwayat';

let list = null; // null = belum dibaca
let loading = null;
const listeners = new Set();

const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function load() {
  loading =
    loading ||
    AsyncStorage.getItem(HISTORY_KEY)
      .then((raw) => {
        list = parseHistory(raw);
        listeners.forEach((l) => l());
      })
      .catch(() => {
        loading = null; // coba lagi nanti; jangan menimpa yang belum terbaca
      });
  return loading;
}

async function change(fn) {
  await load();
  if (!list) return;
  list = fn(list);
  listeners.forEach((l) => l());
  AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(list)).catch(() => {});
}

export const recordHistory = (item) => change((l) => addHistory(l, item));
export const deleteHistory = (key) => change((l) => removeHistory(l, key));
export const clearHistory = () => change(() => []);

/** Daftar riwayat, atau null selama belum terbaca. */
export function useHistory() {
  useEffect(() => {
    load();
  }, []);
  return useSyncExternalStore(subscribe, () => list);
}
