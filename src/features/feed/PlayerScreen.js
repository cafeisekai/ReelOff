import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import HdButton from './HdButton';
import VideoFeed from './VideoFeed';
import { SHADOW } from './layout';
import { useData } from '../../data/DataProvider';
import { usePrefs } from '../../data/PrefsProvider';
import { displayName } from '../../data/items';
import { useCollections } from '../../data/useCollections';
import { useNav, useScreenActive } from '../../shell/nav';
import Empty from '../../ui/Empty';
import { IconButton } from '../../ui/Header';
import Txt from '../../ui/Txt';
import { OVER, SIZE, SPACE } from '../../ui/tokens';
import { useLocal } from '../local/LocalProvider';

/**
 * Pemutar di atas layar lain.
 * - open('playlist', { asset }): semua part, berurutan, lanjut otomatis ke part berikutnya.
 * - open('player', { items, startId, title, collectionId? }): urutan sesuai `items`.
 */
export default function PlayerScreen({ asset, items, startId, title, collectionId }) {
  const { back, open } = useNav();
  const active = useScreenActive();
  const cloud = useData();
  const local = useLocal();
  const { prefs } = usePrefs();
  const { collections, removeItem } = useCollections();
  const { top, bottom } = useSafeAreaInsets();
  const [parts, setParts] = useState(null);
  const [removed, setRemoved] = useState(() => new Set());
  const [focusMode, setFocusMode] = useState(false);
  const isPlaylist = !items;
  const { fetchParts, partCount, locked } = cloud;

  // Daftar part diambil sekali; sinkron ulang di belakang tidak mengocok yang sedang diputar.
  useEffect(() => {
    if (!isPlaylist) return undefined;
    let alive = true;
    fetchParts(asset)
      .then((list) => alive && setParts(list.length ? list : [asset]))
      .catch(() => alive && setParts([asset]));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset?.id]);

  const source = isPlaylist ? parts : items;
  // Koleksi dikunci selagi ditonton: yang dari server keluar dari daftar, yang di HP tetap diputar.
  const videos = useMemo(
    () => source?.filter((v) => !removed.has(v.id) && !(locked && v.source !== 'local')),
    [source, removed, locked]
  );
  const playlist = useMemo(
    () =>
      isPlaylist
        ? { autoNext: true, fetchParts: async () => videos || [] }
        : {
            autoNext: false,
            fetchParts,
            partCount,
            onOpen: (a) => open('playlist', { asset: a }),
          },
    [isPlaylist, videos, fetchParts, partCount, open]
  );

  const empty = videos?.length === 0;
  useEffect(() => {
    if (empty && active) back();
  }, [empty, active, back]);

  // Dari koleksi: hanya dikeluarkan dari koleksi. Selain itu disembunyikan.
  const remove = (id) => {
    if (collectionId) removeItem(collectionId, id);
    else if (String(id).startsWith('local-')) local.hideItem(id);
    else cloud.hideItem(id);
    setRemoved((prev) => new Set(prev).add(id));
  };

  const collection = collections.find((x) => x.id === collectionId);
  const heading = title || collection?.name || (asset ? displayName(asset) : '');

  return (
    <View style={[styles.root, { paddingBottom: bottom }]}>
      {videos?.length ? (
        <VideoFeed
          videos={videos}
          initialVideoId={isPlaylist ? asset.id : startId}
          defaultFit={prefs.fit}
          playbackSpeed={prefs.speed}
          playlist={playlist}
          collectionName={collection?.name ?? null}
          onVideoDeleted={remove}
          onFocusModeChange={setFocusMode}
          suspended={!active}
        />
      ) : (
        <Empty loading />
      )}

      {!focusMode && (
        <View style={[styles.bar, { paddingTop: top }]} pointerEvents="box-none">
          <View style={styles.row} pointerEvents="box-none">
            <View style={styles.side}>
              <IconButton
                icon="arrow-left"
                label="Kembali"
                size={26}
                color={OVER.white}
                onPress={back}
              />
            </View>
            <Txt
              kind="title"
              color={OVER.white}
              numberOfLines={1}
              style={[styles.title, SHADOW]}
              pointerEvents="none">
              {heading}
            </Txt>
            <View style={[styles.side, styles.right]} pointerEvents="box-none">
              <HdButton />
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: OVER.black },
  bar: { position: 'absolute', top: 0, left: 0, right: 0 },
  row: {
    height: SIZE.topBar,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.xs,
  },
  side: { width: SIZE.touch, flexDirection: 'row' },
  right: { justifyContent: 'flex-end' },
  title: { flex: 1, textAlign: 'center' },
});
