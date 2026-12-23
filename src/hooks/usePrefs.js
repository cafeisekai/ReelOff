import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

const FIT_KEY = '@offreel_default_fit';
const SPEED_KEY = '@offreel_playback_speed';

/** Pengaturan tampilan yang diingat: rasio video dan kecepatan saat ditahan. */
export function usePrefs() {
  const [defaultFit, setDefaultFit] = useState('contain');
  const [playbackSpeed, setPlaybackSpeed] = useState(1.5);

  useEffect(() => {
    (async () => {
      const [fit, speed] = await Promise.all([
        AsyncStorage.getItem(FIT_KEY),
        AsyncStorage.getItem(SPEED_KEY),
      ]);
      if (fit) setDefaultFit(fit);
      if (speed) setPlaybackSpeed(parseFloat(speed));
    })();
  }, []);

  const changeDefaultFit = useCallback((fit) => {
    setDefaultFit(fit);
    AsyncStorage.setItem(FIT_KEY, fit).catch(() => {});
  }, []);

  const changePlaybackSpeed = useCallback((speed) => {
    setPlaybackSpeed(speed);
    AsyncStorage.setItem(SPEED_KEY, String(speed)).catch(() => {});
  }, []);

  return { defaultFit, playbackSpeed, changeDefaultFit, changePlaybackSpeed };
}
