// Alur pembaruan dengan penyimpanan dan pemasang sungguhan. Satu untuk seluruh aplikasi.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Legacy from 'expo-file-system/legacy';

import { createFlow } from './alur';
import { VERSION_CODE } from './versi';
import Files from '../../data/files';

const STATE_KEY = '@reeloff_update_state';
// Bukan di cache: sistem boleh mengosongkan cache kapan saja. Folder ini juga dibersihkan oleh
// SudahDiperbarui.kt begitu versi baru terpasang.
const folder = `${Legacy.documentDirectory}pembaruan`;
const at = (name) => `${folder}/${name}`;
const pathOf = (name) => decodeURIComponent(at(name).replace(/^file:\/\//, ''));
const erase = (uri) => Legacy.deleteAsync(uri, { idempotent: true }).catch(() => {});

const disk = {
  size: async (name) => (await Legacy.getInfoAsync(at(name)).catch(() => null))?.size || 0,
  remove: (name) => erase(at(name)),
  clear: () => erase(folder),
  rename: (from, to) => Legacy.moveAsync({ from: at(from), to: at(to) }),
  async download({ url, name, offset, onProgress, onTask }) {
    await Legacy.makeDirectoryAsync(folder, { intermediates: true }).catch(() => {});
    const task = Legacy.createDownloadResumable(
      url,
      at(name),
      {},
      (p) => onProgress(p.totalBytesWritten),
      offset ? String(offset) : undefined
    );
    onTask({ cancel: () => task.cancelAsync().catch(() => {}) });
    const res = await (offset ? task.resumeAsync() : task.downloadAsync());
    return res?.status;
  },
};

const installer = {
  allowed: () => !Files || Files.canInstall(),
  check: (name, info) => Files.checkApk(pathOf(name), info.sha256),
  install: (name, info) => Files.installApk(pathOf(name), info.sha256),
  openSystem: (name) => Files.openApk(pathOf(name)),
  async tidy() {
    await Files?.tidyInstalls?.().catch(() => {});
    await erase(`${Legacy.cacheDirectory}pembaruan`); // tempat lama, sampai 3.3
  },
};

const store = {
  load: async () => JSON.parse((await AsyncStorage.getItem(STATE_KEY)) || 'null'),
  save: (value) => AsyncStorage.setItem(STATE_KEY, JSON.stringify(value)),
};

const listeners = new Set();
export const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const flow = createFlow({
  currentCode: VERSION_CODE,
  store,
  disk,
  installer,
  onChange: () => listeners.forEach((l) => l()),
});

let started = null;
/** Sekali per aplikasi dibuka, sebelum mengecek versi baru. */
export const startFlow = () => (started ||= flow.start().catch(() => {}));
