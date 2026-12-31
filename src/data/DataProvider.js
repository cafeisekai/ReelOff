import { createContext, createElement, useContext } from 'react';

import { useCloudFeed } from './useCloudFeed';
import { useLocal } from '../features/local/LocalProvider';

const DataContext = createContext(null);

/** Daftar media dari server, disinkronkan sekali untuk seluruh aplikasi. */
export function DataProvider({ children }) {
  return createElement(DataContext.Provider, { value: useCloudFeed(true) }, children);
}

/**
 * { items (urutan acak feed), loading, error, feedVersion, refresh(), hideItem(id),
 *   locked (null, 'missing', atau 'invalid': db null dan items kosong sampai kuncinya benar),
 *   fetchParts(item), partCount(item), itemById(id), db, series, hidden }
 */
export const useData = () => useContext(DataContext);

/** resolve(id) -> item lengkap, dari server atau dari HP; null bila sudah tidak ada. */
export function useResolve() {
  const cloud = useData();
  const local = useLocal();
  return (id) => (String(id).startsWith('local-') ? local.itemById(id) : cloud.itemById(id));
}
