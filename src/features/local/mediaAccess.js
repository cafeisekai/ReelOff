// Izin membaca media: akses semua file, atau izin foto dan video.
import * as MediaLibrary from 'expo-media-library';
import { Linking } from 'react-native';

import Files from '../../data/files';

const KINDS = ['photo', 'video'];

export async function hasMediaAccess() {
  if (Files?.hasAllFilesAccess()) return true;
  try {
    return (await MediaLibrary.getPermissionsAsync(false, KINDS)).granted;
  } catch (_) {
    return false;
  }
}

/** Meminta izin; bila sistem tidak mau bertanya lagi, buka setelan aplikasi. */
export async function askMediaAccess() {
  try {
    const result = await MediaLibrary.requestPermissionsAsync(false, KINDS);
    if (!result.granted && result.canAskAgain === false) await Linking.openSettings();
  } catch (_) {
    await Linking.openSettings().catch(() => {});
  }
}
