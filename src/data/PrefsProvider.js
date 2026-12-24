import AsyncStorage from '@react-native-async-storage/async-storage';
import { setVideoCacheSizeAsync } from 'expo-video';
import { createContext, createElement, useContext, useEffect, useMemo, useState } from 'react';

import { PREFS, defaultPrefs, readPref, writePref } from './prefs';

const PrefsContext = createContext(null);
let current = defaultPrefs();

/** Setelan di luar komponen React (mesin unduhan, misalnya). */
export const getPrefs = () => current;

export function PrefsProvider({ children }) {
  const [prefs, setPrefs] = useState(null);

  useEffect(() => {
    (async () => {
      const names = Object.keys(PREFS);
      const next = defaultPrefs();
      try {
        const pairs = await AsyncStorage.multiGet(names.map((n) => PREFS[n].key));
        names.forEach((n, i) => (next[n] = readPref(n, pairs[i][1])));
      } catch (_) {
        /* pakai bawaan */
      }
      // Batas cache hanya bisa diubah sebelum ada pemutar, jadi dipasang di sini.
      try {
        await setVideoCacheSizeAsync(next.cacheLimitMb * 1024 * 1024);
      } catch (_) {
        /* pakai batas bawaan */
      }
      current = next;
      setPrefs(next);
    })();
  }, []);

  const value = useMemo(
    () => ({
      prefs,
      setPref: (name, v) => {
        current = { ...current, [name]: v };
        setPrefs(current);
        const raw = writePref(v);
        const saved =
          raw == null
            ? AsyncStorage.removeItem(PREFS[name].key)
            : AsyncStorage.setItem(PREFS[name].key, raw);
        saved.catch(() => {});
      },
    }),
    [prefs]
  );

  // Layar baru digambar setelah setelan terbaca, supaya tema dan rasio tidak berkedip.
  return prefs ? createElement(PrefsContext.Provider, { value }, children) : null;
}

/** { prefs, setPref(name, value) } */
export const usePrefs = () => useContext(PrefsContext);
