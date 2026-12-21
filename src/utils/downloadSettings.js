// Where downloads go and the permissions that needs.
//
// A folder of the user's own choice (with a Video and a Gambar folder inside) is a real
// folder on shared storage, which Android only lets an app write to with "All files access".
// Without it, downloads go to the gallery as before. (Writing large files into a folder
// picked with the system picker is not possible: that route cannot stream a file in.)
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File } from 'expo-file-system';
import * as Notifications from 'expo-notifications';
import { Linking } from 'react-native';

import { treeUriToPath } from './downloadPlan';

const ROOT_KEY = '@reeloff_download_root';
export const DEFAULT_ROOT = '/storage/emulated/0/Download/ReelOFF';

export async function loadRoot() {
  return (await AsyncStorage.getItem(ROOT_KEY)) || DEFAULT_ROOT;
}

export async function saveRoot(path) {
  if (path && path !== DEFAULT_ROOT) await AsyncStorage.setItem(ROOT_KEY, path);
  else await AsyncStorage.removeItem(ROOT_KEY);
}

/** Lets the user pick a folder with the system picker and keeps its real path. */
export async function pickRoot() {
  const dir = await Directory.pickDirectoryAsync(); // throws when cancelled
  const path = treeUriToPath(dir.uri);
  if (!path) throw new Error('Pilih folder di penyimpanan internal atau kartu SD.');
  await saveRoot(path);
  return path;
}

/** True when the app can create files in `root` (i.e. "All files access" is on). */
export async function folderAccess(root) {
  try {
    const dir = new Directory(`file://${root}`);
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    const probe = new File(dir, '.reeloff-write-test');
    probe.create({ overwrite: true });
    probe.delete();
    return true;
  } catch (_) {
    return false;
  }
}

/** Opens the system screen where "All files access" is switched on for the app. */
export function openAllFilesSettings() {
  return Linking.sendIntent('android.settings.MANAGE_ALL_FILES_ACCESS_PERMISSION').catch(() =>
    Linking.openSettings()
  );
}

export async function notificationsAllowed() {
  try {
    return (await Notifications.getPermissionsAsync()).granted;
  } catch (_) {
    return false;
  }
}

export async function requestNotifications() {
  try {
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch (_) {
    return false;
  }
}
