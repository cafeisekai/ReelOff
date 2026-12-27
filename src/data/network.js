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
export const isTurbo = () => getPrefs().turbo;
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
  // bufferMb membatasi memori; calmSeconds = cadangan sebelum media berikutnya disiapkan.
  wifi: { connections: 16, bufferSeconds: 60, bufferMb: 48, calmSeconds: 15, preload: 2 },
  cellular: { connections: 16, bufferSeconds: 30, bufferMb: 32, calmSeconds: 15, preload: 1 },
  saving: { connections: 4, bufferSeconds: 8, bufferMb: 16, calmSeconds: 6, preload: 0 },
  turbo: { connections: 24, bufferSeconds: 120, bufferMb: 72, calmSeconds: 4, preload: 3 },
};
const MB = 1024 * 1024;

const streamPlan = () => {
  if (isSaving()) return STREAM.saving;
  if (isTurbo()) return STREAM.turbo;
  return cellular ? STREAM.cellular : STREAM.wifi;
};

/** Dipanggil tepat sebelum pemutar dibuat; berlaku untuk video itu dan sesudahnya. */
export function prepareStream() {
  const plan = streamPlan();
  stopPreload(); // jaringan untuk video yang ditonton, dan cache-nya dilepas dulu
  ReeloffFiles?.setConnections?.(plan.connections);
  return plan;
}

const stopPreload = () => ReeloffFiles?.preload?.([], [], 0);

/** Isi yang disiapkan di luar indeksnya: sekitar 6 detik video, 20 detik saat turbo. */
function preloadBytes(item, turbo) {
  const perSecond = item.size > 0 && item.duration > 0 ? item.size / item.duration : 0;
  return Math.round(
    Math.min((turbo ? 12 : 4) * MB, Math.max(MB / 2, perSecond * (turbo ? 20 : 6)))
  );
}

/**
 * Keadaan video yang ditonton. `calm` = cadangannya sudah cukup, atau yang tampil bukan video: awal
 * media berikutnya (`next`) boleh diambil dan unduhan boleh memakai jaringan sepenuhnya.
 */
export function setCalm(calm, next = []) {
  const turbo = isTurbo();
  ReeloffFiles?.setRoom?.(calm || turbo);
  const items = calm
    ? next.filter((m) => m.source === 'cloud' && m.kind === 'video').slice(0, streamPlan().preload)
    : [];
  if (!items.length) return stopPreload();
  return ReeloffFiles?.preload?.(
    items.map((m) => m.uri),
    items.map((m) => preloadBytes(m, turbo)),
    turbo ? 12 : 6
  );
}
