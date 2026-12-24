import * as Network from 'expo-network';
import { useSyncExternalStore } from 'react';

import { getPrefs, usePrefs } from './PrefsProvider';

// Jenis jaringan, untuk hemat data seluler.
let cellular = false;
const listeners = new Set();
const apply = (state) => {
  const next = state?.type === Network.NetworkStateType.CELLULAR;
  if (next === cellular) return;
  cellular = next;
  listeners.forEach((l) => l());
};
Network.getNetworkStateAsync()
  .then(apply)
  .catch(() => {});
try {
  Network.addNetworkStateListener(apply);
} catch (_) {
  /* tidak tersedia: dianggap bukan data seluler */
}

export const onNetworkChange = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const isCellular = () => cellular;

/** true bila hemat data menyala dan HP sedang memakai data seluler. */
export const isSaving = () => getPrefs().dataSaver && cellular;
export function useSaving() {
  const onCellular = useSyncExternalStore(onNetworkChange, isCellular);
  return usePrefs().prefs.dataSaver && onCellular;
}
