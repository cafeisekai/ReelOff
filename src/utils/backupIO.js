// Device side of the backup: storage, expo-crypto, and moving the file in and out
// (local folder, or the Android share sheet which also offers Google Drive).
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import * as Sharing from 'expo-sharing';

import { applyBackup, backupFileName, collectBackup, decryptBackup, encryptBackup } from './backup';

const deps = {
  sha256: async (bytes) =>
    new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes)),
  randomBytes: (n) => Crypto.getRandomBytesAsync(n),
};

const storage = {
  getAsync: (key) => AsyncStorage.getItem(key),
  getSecure: (key) => SecureStore.getItemAsync(key).catch(() => null),
  setAsync: (key, value) => AsyncStorage.setItem(key, value),
  setSecure: (key, value) => SecureStore.setItemAsync(key, value),
};

async function buildFile() {
  const bytes = await encryptBackup(await collectBackup(storage), deps);
  return { bytes, name: backupFileName() };
}

/** Saves the backup into a folder the user picks (Downloads, SD card, Drive's folder...). */
export async function exportToFolder() {
  const { bytes, name } = await buildFile();
  const dir = await Directory.pickDirectoryAsync(); // throws when the picker is cancelled
  const file = dir.createFile(name, 'application/octet-stream');
  file.write(bytes);
  return name;
}

/** Hands the backup to the system share sheet (Google Drive, Files, WhatsApp...). */
export async function exportViaShare() {
  const { bytes, name } = await buildFile();
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(bytes);
  if (!(await Sharing.isAvailableAsync()))
    throw new Error('Berbagi tidak tersedia di perangkat ini.');
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/octet-stream',
    dialogTitle: 'Simpan cadangan ReelOFF',
  });
  return name;
}

/** Lets the user pick a backup (the system picker also lists Google Drive) and restores it. */
export async function importFromPicker() {
  const picked = await File.pickFileAsync(undefined, '*/*'); // throws when cancelled
  const file = Array.isArray(picked) ? picked[0] : picked;
  const payload = await decryptBackup(await file.bytes(), deps);
  return applyBackup(payload, storage);
}
