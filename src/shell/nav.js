import { createContext, createElement, useContext, useEffect, useMemo, useReducer } from 'react';
import { BackHandler } from 'react-native';

import { canGoBack, initialNav, navReducer } from './navState';

const NavContext = createContext(null);
const ActiveContext = createContext(true);

/**
 * useNav():
 *   open('search', { labelId } | { dim } | { none: 'actor' } | {})
 *   open('creator', { id })            id null = "Tanpa kreator"
 *   open('person', { id })             open('photo', { photo, name })   (foto pemeran)
 *   open('playlist', { asset })        semua part dari asset
 *   open('player', { items, startId, title, collectionId? })
 *   open('collection', { id })         open('history')   open('localFolder', { path, name })
 *   open('localFolders')               open('cache')     open('notes')   open('licenses')
 *   back(), setTab(tab), setHomeTab(homeTab)
 */
export function NavProvider({ children }) {
  const [state, dispatch] = useReducer(navReducer, undefined, initialNav);
  const actions = useMemo(
    () => ({
      open: (name, params) => dispatch({ type: 'open', name, params }),
      back: () => dispatch({ type: 'back' }),
      setTab: (tab) => dispatch({ type: 'tab', tab }),
      setHomeTab: (homeTab) => dispatch({ type: 'homeTab', homeTab }),
    }),
    []
  );
  const more = canGoBack(state);
  useEffect(() => {
    if (!more) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      actions.back();
      return true;
    });
    return () => sub.remove();
  }, [more, actions]);
  const value = useMemo(() => ({ ...state, ...actions }), [state, actions]);
  return createElement(NavContext.Provider, { value }, children);
}

export const useNav = () => useContext(NavContext);

export const ScreenActive = ActiveContext.Provider;
/** true bila layar ini yang paling atas. Pemutar harus berhenti saat false. */
export const useScreenActive = () => useContext(ActiveContext);

/** Tombol Kembali untuk keadaan sementara (mode pilih, panel terbuka) selama `on`. */
export function useBack(on, handler) {
  const active = useScreenActive();
  useEffect(() => {
    if (!on || !active) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      handler();
      return true;
    });
    return () => sub.remove();
  }, [on, active, handler]);
}
