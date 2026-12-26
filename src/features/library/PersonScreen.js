import { useMemo } from 'react';

import LabelProfile from './LabelProfile';
import { personMedia } from './pustaka';
import { useData } from '../../data/DataProvider';

/** Halaman pemeran. */
export default function PersonScreen({ id }) {
  const { db, series, hidden } = useData();
  const media = useMemo(
    () => (db ? personMedia(db, series, hidden, id) : []),
    [db, series, hidden, id]
  );
  const label = db?.labels[id];
  return <LabelProfile label={label} name={label?.name || 'Pemeran'} media={media} />;
}
