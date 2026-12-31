// Kunci koleksi di penyimpanan terenkripsi HP. Tidak masuk cadangan (lihat backup.js), dan layar
// hanya pernah menerima nama pemiliknya, bukan kuncinya.
import * as SecureStore from 'expo-secure-store';
import { useEffect, useSyncExternalStore } from 'react';

import { checkKey } from './cloudApi';
import { cleanKey } from './kunci';

const ITEM = 'reeloff_viewer_key';
let saved = null; // { key, name }
let shown = null; // yang boleh dilihat layar: { name, bad }
let version = 0; // naik setiap kunci diganti atau dihapus
let loading = null;
const watchers = new Set(); // layar
const listeners = new Set(); // kunci berganti

const show = (value) => {
  shown = value;
  watchers.forEach((l) => l());
};

/** Kunci yang tersimpan: { key, version }. Tidak pernah gagal; tanpa kunci, key-nya null. */
export async function loadKey() {
  loading =
    loading ||
    SecureStore.getItemAsync(ITEM)
      .then((raw) => {
        const value = raw ? JSON.parse(raw) : null;
        // Kunci yang diisi selagi membaca tidak boleh tertimpa.
        if (version || !value?.key) return;
        saved = value;
        show({ name: value.name, bad: false });
      })
      .catch(() => {
        loading = null; // coba lagi nanti
      });
  await loading;
  return { key: saved?.key ?? null, version };
}

export const keyVersion = () => version;

/** listener(true) = kunci baru yang sudah diuji, listener(false) = kunci dihapus. */
export const onKeyChange = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

function changed(value) {
  saved = value;
  version += 1;
  show(value && { name: value.name, bad: false });
  listeners.forEach((l) => l(!!value));
}

/** Menguji lalu menyimpan. Hasilnya sama dengan checkKey, ditambah 'unsaved' bila HP menolak. */
export async function submitKey(text) {
  const key = cleanKey(text);
  const check = await checkKey(key);
  if (check.result !== 'ok') return check;
  const value = { key, name: check.name };
  try {
    await SecureStore.setItemAsync(ITEM, JSON.stringify(value));
  } catch (_) {
    return { result: 'unsaved' };
  }
  changed(value);
  return check;
}

/** false bila HP menolak menghapusnya. */
export async function removeKey() {
  try {
    await SecureStore.deleteItemAsync(ITEM);
  } catch (_) {
    return false;
  }
  changed(null);
  return true;
}

/** Memeriksa lagi kunci yang tersimpan: namanya bisa diganti, kuncinya bisa dicabut. */
export async function recheckKey() {
  const { key, version: before } = await loadKey();
  if (!key) return;
  const { result, name } = await checkKey(key);
  if (version !== before) return;
  if (result === 'invalid') show({ name: saved.name, bad: true });
  if (result !== 'ok') return;
  if (name !== saved.name) {
    saved = { key, name };
    SecureStore.setItemAsync(ITEM, JSON.stringify(saved)).catch(() => {});
  }
  show({ name, bad: false });
}

/** { name, bad } pemilik kunci yang tersimpan, atau null. bad = ternyata sudah tidak berlaku. */
export function useKey() {
  useEffect(() => {
    loadKey();
  }, []);
  return useSyncExternalStore(
    (l) => {
      watchers.add(l);
      return () => watchers.delete(l);
    },
    () => shown
  );
}
