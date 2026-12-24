import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

// Titik merah: 'liked' (tab Disukai), 'collections', 'downloads'. Tetap ada setelah aplikasi
// ditutup, hilang saat layarnya dibuka.
const KEY = '@reeloff_dots';
let dots = {};
const listeners = new Set();

function set(next) {
  dots = next;
  listeners.forEach((l) => l());
}

AsyncStorage.getItem(KEY)
  .then((raw) => raw && set({ ...JSON.parse(raw), ...dots }))
  .catch(() => {});

function change(name, on) {
  if (!!dots[name] === on) return;
  set({ ...dots, [name]: on });
  AsyncStorage.setItem(KEY, JSON.stringify(dots)).catch(() => {});
}

export const markDot = (name) => change(name, true);
export const clearDot = (name) => change(name, false);
export const useDots = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => dots
  );
