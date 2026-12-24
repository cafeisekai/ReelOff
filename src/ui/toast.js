import { Platform, ToastAndroid } from 'react-native';

/** Pesan singkat di bawah layar. Satu-satunya tempat ToastAndroid dipanggil. */
export function toast(message, long = false) {
  if (Platform.OS !== 'android') return;
  ToastAndroid.show(message, long ? ToastAndroid.LONG : ToastAndroid.SHORT);
}
