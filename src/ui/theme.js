import { createContext, createElement, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { DARK, FEED, LIGHT } from './tokens';
import { usePrefs } from '../data/PrefsProvider';

const ThemeContext = createContext({ c: DARK, dark: true });

/** Tema dari setelan (Ikut HP, Terang, Gelap). */
export function ThemeProvider({ children }) {
  const system = useColorScheme();
  const { prefs } = usePrefs();
  const dark = prefs.theme === 'auto' ? system === 'dark' : prefs.theme === 'dark';
  const value = useMemo(() => ({ c: dark ? DARK : LIGHT, dark }), [dark]);
  return createElement(ThemeContext.Provider, { value }, children);
}

const FEED_THEME = { c: FEED, dark: true };

/** Bungkus feed dan pemutar: isinya selalu gelap, apa pun tema HP-nya. */
export function FeedTheme({ children }) {
  return createElement(ThemeContext.Provider, { value: FEED_THEME }, children);
}

/** { c: warna tema, dark } */
export const useTheme = () => useContext(ThemeContext);
