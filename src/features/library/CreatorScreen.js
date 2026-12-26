import { useMemo } from 'react';

import ProfilePage from './ProfilePage';
import { creatorMedia } from './pustaka';
import { useData } from '../../data/DataProvider';
import { toCreator } from '../../data/cloudData';
import Avatar from '../../ui/Avatar';

/** Halaman kreator; id null = "Tanpa kreator". */
export default function CreatorScreen({ id = null }) {
  const { db, series, hidden } = useData();
  const media = useMemo(
    () => (db ? creatorMedia(db, series, hidden, id) : []),
    [db, series, hidden, id]
  );
  const label = id == null ? null : db?.labels[id];
  const creator = label ? toCreator(label) : null;
  return (
    <ProfilePage
      name={id == null ? 'Tanpa kreator' : creator?.name || 'Kreator'}
      picture={<Avatar url={creator?.avatarUrl} size={96} />}
      media={media}
    />
  );
}
