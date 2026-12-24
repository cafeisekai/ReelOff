import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLocal } from './LocalProvider';
import { baseName, folderItems, isInside, rowToItem } from './localItems.js';
import { usePrefs } from '../../data/PrefsProvider';
import Files from '../../data/files';
import { useCollections } from '../../data/useCollections';
import { useNav } from '../../shell/nav';
import Empty from '../../ui/Empty';
import Header from '../../ui/Header';
import MediaGrid, { ViewToggle } from '../../ui/MediaGrid';

/** Grid isi satu folder di HP. */
export default function LocalFolderScreen({ path, name }) {
  const { back, open } = useNav();
  const { prefs, setPref } = usePrefs();
  const { likedKeys } = useCollections();
  const local = useLocal();
  const { bottom } = useSafeAreaInsets();
  const title = name || baseName(path);
  const { refresh, status, folders, hidden } = local;

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Folder di luar pilihan (dibuka dari koleksi) dibaca sendiri.
  const outside = status === 'ready' && !folders.some((f) => isInside(path, f));
  const [own, setOwn] = useState(null);
  useEffect(() => {
    if (!outside) return undefined;
    let alive = true;
    Promise.resolve(Files?.queryMedia?.([path]) ?? [])
      .then((rows) => alive && setOwn(rows.map(rowToItem)))
      .catch(() => alive && setOwn([]));
    return () => {
      alive = false;
    };
  }, [outside, path]);

  const items = useMemo(() => {
    const source = outside ? (own || []).filter((it) => !hidden.has(it.id)) : local.items;
    return folderItems(source, path);
  }, [outside, own, hidden, local.items, path]);

  const play = useCallback(
    (item) => open('player', { items, startId: item.id, title }),
    [open, items, title]
  );

  let empty = <Empty icon="folder-open-outline" title="Folder ini kosong" />;
  if (status === 'permission') {
    empty = (
      <Empty
        icon="phone-portrait-outline"
        title="Perlu izin"
        text="Izinkan ReelOFF membaca video dan gambar di HP."
        action="Beri izin"
        onAction={local.requestPermission}
      />
    );
  } else if (status === 'loading' || (outside && !own)) {
    empty = <Empty loading />;
  }

  return (
    <View style={styles.root}>
      <Header
        title={title}
        onBack={back}
        right={<ViewToggle view={prefs.viewLocal} onChange={(v) => setPref('viewLocal', v)} />}
      />
      <MediaGrid
        items={items}
        view={prefs.viewLocal}
        onPress={play}
        likedKeys={likedKeys}
        empty={empty}
        bottomSpace={bottom}
      />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
