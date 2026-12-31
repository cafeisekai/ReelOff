import { Image } from 'expo-image';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import NameForm from './NameForm';
import { useData } from '../../data/DataProvider';
import { usePrefs } from '../../data/PrefsProvider';
import { LIKED_ID } from '../../data/collections';
import { openRecords } from '../../data/kunci';
import { useCollections } from '../../data/useCollections';
import { useNav } from '../../shell/nav';
import ConfirmSheet from '../../ui/ConfirmSheet';
import Header from '../../ui/Header';
import Icon from '../../ui/Icon';
import { ViewToggle } from '../../ui/MediaGrid';
import Sheet, { SheetRow } from '../../ui/Sheet';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { toast } from '../../ui/toast';
import { RADIUS, SPACE } from '../../ui/tokens';

const NEW = { id: 'new' };

/** Tab Koleksi: semua koleksi buatan sendiri (Disukai punya tab sendiri di Beranda). */
export default function CollectionsScreen() {
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const { open } = useNav();
  const { prefs, setPref } = usePrefs();
  const { collections, recordsOf, create, rename, remove, move } = useCollections();
  const { locked } = useData();
  const [creating, setCreating] = useState(false);
  const [menu, setMenu] = useState(null); // { id, mode: 'menu' | 'rename' }
  const [doomed, setDoomed] = useState(null);

  const mine = collections.filter((x) => x.id !== LIKED_ID);
  const view = prefs.viewCollections;
  const grid = view === 'grid';
  const cardWidth = (width - SPACE.m * 3) / 2;
  const target = mine.find((x) => x.id === menu?.id);
  const at = mine.indexOf(target);
  const close = () => setMenu(null);

  const renderItem = ({ item }) => {
    const isNew = item === NEW;
    const cover = isNew ? null : openRecords(recordsOf(item.id), locked).shown[0]?.thumb;
    const art = grid ? { width: cardWidth, height: cardWidth } : styles.rowArt;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isNew ? 'Buat koleksi' : item.name}
        onPress={() => (isNew ? setCreating(true) : open('collection', { id: item.id }))}
        onLongPress={isNew ? undefined : () => setMenu({ id: item.id, mode: 'menu' })}
        style={({ pressed }) => [
          grid ? { width: cardWidth } : styles.row,
          pressed && styles.pressed,
        ]}>
        <View style={[styles.art, art, { backgroundColor: c.input }]}>
          {cover ? (
            <Image
              source={{ uri: cover }}
              recyclingKey={item.id}
              contentFit="cover"
              cachePolicy="memory-disk"
              style={StyleSheet.absoluteFill}
            />
          ) : (
            <Icon name={isNew ? 'plus' : 'bookmark'} size={grid ? 40 : 24} color="muted" />
          )}
        </View>
        <View style={grid ? styles.cardText : styles.flex}>
          <Txt numberOfLines={1}>{isNew ? 'Buat koleksi' : item.name}</Txt>
          {!isNew && (
            <Txt kind="caption" color="muted">
              {item.keys.length} media
            </Txt>
          )}
        </View>
      </Pressable>
    );
  };

  return (
    <View style={[styles.flex, { backgroundColor: c.bg }]}>
      <Header
        title="Koleksi"
        right={<ViewToggle view={view} onChange={(v) => setPref('viewCollections', v)} />}
      />
      <FlatList
        key={view}
        data={[NEW, ...mine]}
        keyExtractor={(x) => x.id}
        numColumns={grid ? 2 : 1}
        columnWrapperStyle={grid ? styles.column : undefined}
        contentContainerStyle={grid ? styles.grid : styles.list}
        renderItem={renderItem}
        ListFooterComponent={
          <Txt kind="caption" color="muted" style={styles.hint}>
            {mine.length
              ? 'Tahan koleksi untuk ganti nama, mengurutkan, atau menghapus.'
              : 'Belum ada koleksi. Buat satu, lalu isi lewat tombol simpan pada media.'}
          </Txt>
        }
      />

      <Sheet visible={creating} title="Buat koleksi" onClose={() => setCreating(false)}>
        <NameForm
          action="Buat"
          onSubmit={(name) => {
            create(name);
            setCreating(false);
          }}
        />
      </Sheet>

      <Sheet
        visible={!!target}
        title={menu?.mode === 'rename' ? 'Ganti nama' : target?.name}
        onClose={close}>
        {menu?.mode === 'rename' ? (
          <NameForm
            initial={target?.name}
            action="Simpan"
            onSubmit={(name) => {
              rename(menu.id, name);
              close();
            }}
          />
        ) : (
          <>
            <SheetRow
              icon="square-pen"
              title="Ganti nama"
              onPress={() => setMenu({ id: menu.id, mode: 'rename' })}
            />
            {at > 0 && (
              <SheetRow icon="arrow-up" title="Naikkan urutan" onPress={() => move(menu.id, -1)} />
            )}
            {at < mine.length - 1 && (
              <SheetRow
                icon="arrow-down"
                title="Turunkan urutan"
                onPress={() => move(menu.id, 1)}
              />
            )}
            <SheetRow
              icon="trash-2"
              title="Hapus koleksi"
              danger
              onPress={() => {
                setDoomed(target);
                close();
              }}
            />
          </>
        )}
      </Sheet>

      <ConfirmSheet
        visible={!!doomed}
        title="Hapus koleksi?"
        text={`Koleksi “${doomed?.name || ''}” dihapus. Medianya tidak ikut terhapus.`}
        action="Hapus"
        onConfirm={() => {
          remove(doomed.id);
          toast('Koleksi dihapus');
        }}
        onClose={() => setDoomed(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.6 },
  grid: { padding: SPACE.m, gap: SPACE.l },
  list: { paddingVertical: SPACE.s },
  column: { gap: SPACE.m },
  art: {
    borderRadius: RADIUS.m,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: { paddingTop: SPACE.s },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.m,
    paddingHorizontal: SPACE.l,
    paddingVertical: SPACE.s,
  },
  rowArt: { width: 64, height: 64 },
  hint: { textAlign: 'center', padding: SPACE.l },
});
