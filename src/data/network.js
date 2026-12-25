import * as Network from 'expo-network';
import { useSyncExternalStore } from 'react';

import { getPrefs, usePrefs } from './PrefsProvider';
import ReeloffFiles from './files';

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

/**
 * Seberapa jauh video diunduh ke depan. Internet Archive membatasi kecepatan per sambungan (sekitar
 * 0,1 MB/detik), jadi video diambil lewat beberapa sambungan sekaligus. Hemat data: jatahnya kecil,
 * supaya video yang dilewati tidak banyak terunduh.
 */
export const STREAM = {
  normal: { connections: 8, bufferSeconds: 30 },
  saving: { connections: 4, bufferSeconds: 8 },
};

/** Dipanggil tepat sebelum pemutar dibuat; berlaku untuk video itu dan sesudahnya. */
export function prepareStream() {
  const plan = isSaving() ? STREAM.saving : STREAM.normal;
  ReeloffFiles?.setConnections?.(plan.connections);
  return plan;
}
