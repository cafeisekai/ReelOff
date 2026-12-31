// Lembar "Kunci koleksi" dipasang sekali di kerangka dan bisa dibuka dari layar mana pun.
let open = false;
const listeners = new Set();
const set = (value) => {
  open = value;
  listeners.forEach((l) => l());
};

export const openKeySheet = () => set(true);
export const closeKeySheet = () => set(false);
export const isKeySheetOpen = () => open;
export const subscribeKeySheet = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
