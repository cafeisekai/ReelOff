import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { recordHistory } from './historyStore';
import { usePrefs } from '../../data/PrefsProvider';
import { useActiveMedia } from '../../data/activeMedia';

const MIN_MS = 3000;

/** Tanpa tampilan: mencatat media yang tampil minimal 3 detik. */
export default function HistoryRecorder() {
  const item = useActiveMedia();
  const on = usePrefs().prefs.history;
  // Sinkron menyusun ulang objek item; hitungan 3 detik hanya diulang bila medianya berganti.
  const latest = useRef(item);
  latest.current = item;
  const id = item?.id;

  useEffect(() => {
    if (!on || !id) return undefined;
    const timer = setTimeout(() => {
      if (AppState.currentState !== 'background') recordHistory(latest.current);
    }, MIN_MS);
    return () => clearTimeout(timer);
  }, [id, on]);

  return null;
}
