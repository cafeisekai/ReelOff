import { useSyncExternalStore } from 'react';

// Media yang sedang tampil di feed atau pemutar (null saat tertutup layar lain). Diisi
// VideoFeed; dibaca riwayat tontonan dan lapisan buram.
let active = null;
const listeners = new Set();

export const getActiveMedia = () => active;
export function setActiveMedia(item) {
  if (active === item) return;
  active = item;
  listeners.forEach((l) => l());
}
export const useActiveMedia = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => active
  );
