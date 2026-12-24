import { useSyncExternalStore } from 'react';

// Sebagian perintah cache video hanya boleh jalan bila tidak ada pemutar. Selama gerbang ini
// tertutup, VideoFeed melepas semua pemutarnya.
let open = true;
const listeners = new Set();
const set = (value) => {
  open = value;
  listeners.forEach((l) => l());
};

export const usePlayersAllowed = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open
  );

/** Melepas semua pemutar, menjalankan `task`, lalu memasangnya kembali. */
export async function withoutPlayers(task) {
  set(false);
  try {
    await new Promise((r) => setTimeout(r, 400)); // beri waktu pemutar dilepas
    return await task();
  } finally {
    set(true);
  }
}
