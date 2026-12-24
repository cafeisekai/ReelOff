import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import SavedGrid from './SavedGrid';
import { useCollections } from '../../data/useCollections';
import { useNav } from '../../shell/nav';
import Empty from '../../ui/Empty';
import Header from '../../ui/Header';
import { useTheme } from '../../ui/theme';

/** Isi satu koleksi. */
export default function CollectionScreen({ id }) {
  const { c } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { back } = useNav();
  const collection = useCollections().collections.find((x) => x.id === id);
  return (
    <View style={[styles.flex, { backgroundColor: c.bg }]}>
      <Header title={collection?.name || 'Koleksi'} onBack={back} />
      {collection ? (
        <SavedGrid
          id={id}
          viewPref="viewCollection"
          play={{ title: collection.name, collectionId: id }}
          removeLabel="Keluarkan"
          playButton
          bottomSpace={bottom}
          empty={
            <Empty
              icon="bookmark-outline"
              title="Masih kosong"
              text="Tekan tombol simpan pada media untuk menaruhnya di sini."
            />
          }
        />
      ) : (
        <Empty icon="bookmark-outline" title="Koleksi ini sudah dihapus" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
