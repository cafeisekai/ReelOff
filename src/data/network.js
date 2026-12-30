import * as Network from 'expo-network';
import { useSyncExternalStore } from 'react';

import { getPrefs, usePrefs } from './PrefsProvider';
import ReeloffFiles from './files';

// Jenis jaringan, untuk hemat data seluler.
let cellular = false;
const listeners = new Set();
// HP tersambung ke jaringan apa pun. Belum diketahui = dianggap tersambung.
let online = true;
let type = null;
const apply = (state) => {
  const nowCellular = state?.type === Network.NetworkStateType.CELLULAR;
  const nowOnline = state?.isConnected !== false && state?.type !== Network.NetworkStateType.NONE;
  const moved = type !== null && state?.type !== type;
  if (state?.type) type = state.type;
  if (nowCellular === cellular && nowOnline === online && !moved) return;
  // Sambungan lama ikut mati bersama jaringannya: diputus sekarang, supaya langsung dibuka lagi.
  if (nowOnline && (moved || !online)) ReeloffFiles?.networkChanged?.();
  cellular = nowCellular;
  online = nowOnline;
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
export const isOnline = () => online;
export const useOnline = () => useSyncExternalStore(onNetworkChange, isOnline);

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
  // bufferMb membatasi memori; calmSeconds = cadangan sebelum media berikutnya disiapkan; preload =
  // banyak video yang awalnya disiapkan, indexes = yang indeksnya saja.
  wifi: {
    connections: 16,
    bufferSeconds: 60,
    bufferMb: 48,
    calmSeconds: 15,
    preload: 2,
    indexes: 5,
  },
  cellular: {
    connections: 16,
    bufferSeconds: 30,
    bufferMb: 32,
    calmSeconds: 15,
    preload: 1,
    indexes: 3,
  },
  saving: {
    connections: 4,
    bufferSeconds: 8,
    bufferMb: 16,
    calmSeconds: 6,
    preload: 0,
    indexes: 0,
  },
  turbo: {
    connections: 24,
    bufferSeconds: 120,
    bufferMb: 72,
    calmSeconds: 4,
    preload: 3,
    indexes: 8,
  },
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

// Video yang akan tampil pertama saat aplikasi dibuka lagi (useCloudFeed), disiapkan dari sekarang.
let opener = null;
export const setOpener = (item) => {
  opener = item;
};

/** Isi yang disiapkan di luar indeksnya, dalam byte, untuk `seconds` detik video. */
function headBytes(item, seconds) {
  const perSecond = item.size > 0 && item.duration > 0 ? item.size / item.duration : 0;
  const most = seconds > 6 ? 12 : 4;
  return Math.round(Math.min(most * MB, Math.max(MB / 2, perSecond * seconds)));
}

/**
 * Yang disiapkan selama video sekarang aman: [{ uri, bytes }], berurutan. `next` = media sesudahnya,
 * `ending` = video sekarang hampir habis. bytes 0 = indeksnya saja.
 */
export function preloadPlan({ plan, turbo, current, next = [], ending, first }) {
  if (!plan.preload) return [];
  const videos = (list) => list.filter((m) => m?.source === 'cloud' && m.kind === 'video');
  const seconds = turbo || ending ? 20 : 6;
  const upcoming = videos(next);
  const list = [
    ...upcoming.slice(0, plan.preload).map((m) => ({ uri: m.uri, bytes: headBytes(m, seconds) })),
    ...videos([first]).map((m) => ({ uri: m.uri, bytes: headBytes(m, 6) })),
    ...[...videos([current]), ...upcoming.slice(plan.preload, plan.indexes)].map((m) => ({
      uri: m.uri,
      bytes: 0,
    })),
  ];
  return list.filter((a, i) => list.findIndex((b) => b.uri === a.uri) === i);
}

/**
 * Keadaan video yang ditonton. `calm` = cadangannya sudah cukup, atau yang tampil bukan video:
 * media lain (lihat preloadPlan) boleh diambil dan unduhan boleh memakai jaringan sepenuhnya.
 */
export function setCalm(calm, media = {}) {
  const turbo = isTurbo();
  ReeloffFiles?.setRoom?.(calm || turbo);
  const list = calm ? preloadPlan({ plan: streamPlan(), turbo, first: opener, ...media }) : [];
  if (!list.length) return stopPreload();
  return ReeloffFiles?.preload?.(
    list.map((x) => x.uri),
    list.map((x) => x.bytes),
    turbo ? 12 : 6
  );
}
