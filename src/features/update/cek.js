/* global AbortController */
// Mengambil latest.json dan memberi tahu UpdateHost bila ada versi baru.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { LATEST_URL, isNewer, isSnoozed, parseLatest, shouldCheck } from './logika';
import { VERSION_CODE } from './versi';

const CHECKED_KEY = '@reeloff_update_checked';
export const SNOOZE_KEY = '@reeloff_update_later';
const listeners = new Set();

export function onOffer(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
// null = tampilkan lagi yang sudah ada.
const offer = (info) => listeners.forEach((l) => l(info));

async function fetchLatest() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(LATEST_URL, {
      signal: controller.signal,
      headers: { 'cache-control': 'no-cache' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const latest = parseLatest(await res.json());
    if (!latest) throw new Error('latest.json tidak sah');
    await AsyncStorage.setItem(CHECKED_KEY, String(Date.now()));
    return latest;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Saat aplikasi dibuka: diam saja bila gagal. `state` = keadaan alur pembaruan; APK yang sudah
 * terunduh ditawarkan lagi tanpa bertanya ke server.
 */
export async function autoCheck(state) {
  try {
    if (state?.step === 'ready' || state?.step === 'failed') {
      const saved = JSON.parse((await AsyncStorage.getItem(SNOOZE_KEY)) || 'null');
      if (!isSnoozed(saved, state.info.versionCode)) offer(null);
    }
    if (!shouldCheck(Number(await AsyncStorage.getItem(CHECKED_KEY)))) return;
    const latest = await fetchLatest();
    if (!isNewer(latest, VERSION_CODE)) return;
    const later = JSON.parse((await AsyncStorage.getItem(SNOOZE_KEY)) || 'null');
    if (!isSnoozed(later, latest.versionCode)) offer(latest);
  } catch (_) {
    /* tanpa internet atau GitHub mati: tidak ada pesan */
  }
}

/** Tombol cek di Pengaturan: selalu langsung. -> 'update' | 'latest' | 'failed' */
export async function manualCheck() {
  try {
    const latest = await fetchLatest();
    if (!isNewer(latest, VERSION_CODE)) return 'latest';
    offer(latest);
    return 'update';
  } catch (_) {
    return 'failed';
  }
}
