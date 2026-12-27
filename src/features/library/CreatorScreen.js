import { useMemo } from 'react';

import LabelProfile from './LabelProfile';
import { castOf, creatorMedia } from './pustaka';
import { useData } from '../../data/DataProvider';
import Avatar from '../../ui/Avatar';

/** Halaman kreator; id null = "Tanpa kreator" (memakai ikon aplikasi). */
export default function CreatorScreen({ id = null }) {
  const { db, series, hidden } = useData();
  const media = useMemo(
    () => (db ? creatorMedia(db, series, hidden, id) : []),
    [db, series, hidden, id]
  );
  const cast = useMemo(() => (db ? castOf(db, series, media) : []), [db, series, media]);
  const label = id == null ? null : db?.labels[id];
  return (
    <LabelProfile
      label={label}
      name={id == null ? 'Tanpa kreator' : label?.name || 'Kreator'}
      media={media}
      cast={cast}
      square
      picture={id == null ? <Avatar size={96} /> : null}
    />
  );
}
