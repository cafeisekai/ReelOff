import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import * as C from './collections';
import { markDot } from './dots';

const CollectionsContext = createContext(null);

/**
 * Keeps every collection (including the built-in "Disukai" likes) in memory and in
 * AsyncStorage. Wrap the app in <CollectionsProvider> and read it with useCollections().
 */
export function CollectionsProvider({ children }) {
  const [state, setState] = useState(C.emptyState);
  const [ready, setReady] = useState(false);
  const latest = useRef(state);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(C.STORAGE_KEY);
        if (raw) {
          const loaded = C.normalizeState(JSON.parse(raw));
          latest.current = loaded;
          setState(loaded);
        }
      } catch (e) {
        console.warn('Collections restore failed:', e);
      } finally {
        setReady(true);
      }
    })();
  }, []);

  // Applies a pure change and saves it. Ignored until the saved data has been read,
  // so an early tap can never overwrite the collections on disk with an empty list.
  const commit = useCallback(
    (change) => {
      if (!ready) return null;
      const outcome = change(latest.current);
      const next = outcome.state ?? outcome;
      if (next !== latest.current) {
        latest.current = next;
        setState(next);
        AsyncStorage.setItem(C.STORAGE_KEY, JSON.stringify(next)).catch((e) =>
          console.warn('Collections save failed:', e)
        );
      }
      return outcome;
    },
    [ready]
  );

  const value = useMemo(
    () => ({
      ready,
      collections: state.collections,
      likedKeys: C.likedKeySet(state),
      savedKeys: C.savedKeySet(state),
      containing: (key) => state.collections.filter((c) => c.keys.includes(key)).map((c) => c.id),
      recordsOf: (id) => C.recordsOf(state, id),
      // Double tap: only ever adds, so a stray second double-tap cannot un-like.
      like: (item) => {
        if (!C.has(latest.current, C.LIKED_ID, item.id)) markDot('liked');
        return commit((s) => (C.has(s, C.LIKED_ID, item.id) ? s : C.addTo(s, C.LIKED_ID, item)));
      },
      toggleLike: (item) => {
        if (!C.has(latest.current, C.LIKED_ID, item.id)) markDot('liked');
        return commit((s) => C.toggleIn(s, C.LIKED_ID, item));
      },
      toggleIn: (id, item) => {
        if (!C.has(latest.current, id, item.id))
          markDot(id === C.LIKED_ID ? 'liked' : 'collections');
        return commit((s) => C.toggleIn(s, id, item));
      },
      removeItem: (id, key) => commit((s) => C.removeFrom(s, id, key)),
      create: (name, item) => {
        if (item) markDot('collections');
        const out = commit((s) => {
          const made = C.create(s, name);
          return made.id && item
            ? { state: C.addTo(made.state, made.id, item), id: made.id }
            : made;
        });
        return out?.id ?? null;
      },
      rename: (id, name) => commit((s) => C.rename(s, id, name)),
      remove: (id) => commit((s) => C.remove(s, id)),
      move: (id, delta) => commit((s) => C.move(s, id, delta)),
    }),
    [state, ready, commit]
  );

  return createElement(CollectionsContext.Provider, { value }, children);
}

export function useCollections() {
  const ctx = useContext(CollectionsContext);
  if (!ctx) throw new Error('useCollections must be used inside <CollectionsProvider>');
  return ctx;
}
