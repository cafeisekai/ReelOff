import { useSyncExternalStore } from 'react';

import ConfirmSheet from './ConfirmSheet';

// Pengganti Alert bawaan Android: satu lembar untuk seluruh aplikasi, bisa dipanggil dari mana saja.
let state = { visible: false };
const listeners = new Set();
const set = (value) => {
  state = value;
  listeners.forEach((l) => l());
};

/** Bertanya: { title, text, action, cancel?, onConfirm }. */
export const ask = (options) => set({ ...options, visible: true });

/** Memberi tahu, dengan satu tombol. */
export const tell = (title, text) => ask({ title, text, action: 'Oke', cancel: null });

const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function DialogHost() {
  const shown = useSyncExternalStore(subscribe, () => state);
  return <ConfirmSheet {...shown} onClose={() => set({ ...state, visible: false })} />;
}
