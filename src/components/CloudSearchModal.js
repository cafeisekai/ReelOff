import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Keyboard,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import FilterPanel from './FilterPanel';
import {
  DIMS,
  labelCounts,
  labelFacets,
  MEDIA_TYPES,
  mediaType,
  playList,
  searchMedia,
  toFeedItem,
} from '../utils/cloudData';
import { C } from '../utils/theme';

const TITLES = { country: 'Negara', character: 'Pemeran', actor: 'Kreator', tag: 'Tag' };
const TYPE_NAMES = { video: 'Video', gif: 'GIF', image: 'Gambar' };
const NONE = {};

/**
 * Cari dan saring daftar ReelOFF yang sudah ada di HP (tanpa request ke server). Tanpa kata
 * dan saringan, semua media tampil. `onPlay` menerima daftar siap putar untuk PlaylistModal.
 */
export default function CloudSearchModal({ visible, onClose, db, series, hidden, onPlay }) {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState(NONE);
  const [panelOpen, setPanelOpen] = useState(false);

  // Tiap kali dibuka, mulai bersih.
  useEffect(() => {
    if (!visible) return;
    setQuery('');
    setFilters(NONE);
    setPanelOpen(false);
  }, [visible]);

  const groups = useMemo(() => {
    if (!visible || !db) return [];
    const counts = labelCounts(db, hidden);
    return [
      {
        key: 'type',
        title: 'Tipe media',
        options: MEDIA_TYPES.map((id) => ({ id, name: TYPE_NAMES[id] })),
      },
      { key: 'dim', title: 'Jenis', options: DIMS.map((id) => ({ id, name: id })) },
      ...Object.entries(labelFacets(db, hidden))
        .filter(([, list]) => list.length)
        .map(([key, list]) => ({
          key,
          title: TITLES[key],
          options: list.map((l) => ({ id: l.id, name: l.name, count: counts.get(l.id) })),
        })),
    ];
  }, [visible, db, hidden]);
  const active = Object.values(filters).filter((v) => v !== undefined).length;
  const results = useMemo(
    () => (visible && db ? searchMedia(db, series, hidden, { query, ...filters }) : []),
    [visible, db, series, hidden, query, filters]
  );

  const set = (key, value) => setFilters((prev) => ({ ...prev, [key]: value }));

  const play = (startId) =>
    onPlay({
      items: playList(db, series, results),
      startId,
      title: `Hasil · ${results.length}`,
    });

  const renderRow = ({ item: m }) => {
    const parts = m.part_no != null ? series.get(m.series_id)?.length : 0;
    const kind = parts ? `Playlist · ${parts} part` : TYPE_NAMES[mediaType(m)];
    return (
      <TouchableOpacity style={styles.row} onPress={() => play(m.id)} activeOpacity={0.7}>
        <Image
          source={toFeedItem(db, m, series).thumbUri}
          style={styles.thumb}
          contentFit="cover"
        />
        <View style={styles.rowText}>
          <Text style={styles.title} numberOfLines={2}>
            {m.name}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {kind} · {m.dim}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        <SafeAreaView style={styles.fill} edges={['top', 'left', 'right', 'bottom']}>
          <View style={styles.bar}>
            <TouchableOpacity style={styles.back} onPress={onClose} hitSlop={8}>
              <Ionicons name="chevron-down" size={22} color="#fff" />
            </TouchableOpacity>
            <View style={styles.inputWrap}>
              <Ionicons name="search" size={16} color={C.muted} />
              <TextInput
                style={styles.input}
                value={query}
                onChangeText={setQuery}
                placeholder="Cari nama, pemeran, tag"
                placeholderTextColor={C.muted}
                autoCorrect={false}
                returnKeyType="search"
              />
              {!!query && (
                <Pressable onPress={() => setQuery('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={18} color={C.muted} />
                </Pressable>
              )}
            </View>
            <TouchableOpacity
              style={styles.back}
              onPress={() => {
                Keyboard.dismiss();
                setPanelOpen((v) => !v);
              }}
              hitSlop={8}>
              <Ionicons
                name={active || panelOpen ? 'filter-circle' : 'filter'}
                size={24}
                color={active || panelOpen ? C.accent : C.muted}
              />
              {active > 0 && <Text style={styles.badge}>{active}</Text>}
            </TouchableOpacity>
          </View>

          {panelOpen && (
            <FilterPanel
              groups={groups}
              values={filters}
              onChange={set}
              onReset={() => setFilters(NONE)}
            />
          )}

          <View style={styles.countRow}>
            <Text style={styles.filterTitle}>Hasil ({results.length})</Text>
            {results.length > 0 && (
              <TouchableOpacity style={styles.playAll} onPress={() => play(results[0].id)}>
                <Ionicons name="play" size={14} color="#000" />
                <Text style={styles.playAllText}>Putar semua</Text>
              </TouchableOpacity>
            )}
          </View>

          <FlatList
            data={results}
            keyExtractor={(m) => m.id}
            renderItem={renderRow}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={styles.empty}>Tidak ada hasil.</Text>}
          />
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  fill: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  inputWrap: {
    flex: 1,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: C.input,
  },
  input: { flex: 1, color: '#fff', fontSize: 15, paddingVertical: 0 },
  filterRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingTop: 8 },
  filterTitle: { color: C.muted, fontSize: 12, fontWeight: '700', width: 70 },
  chips: { gap: 8, paddingRight: 14 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: C.input },
  chipActive: { backgroundColor: '#fff' },
  chipText: { color: '#aaa', fontSize: 13, fontWeight: '600' },
  chipTextActive: { color: C.bg },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 54,
  },
  playAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: '#fff',
  },
  playAllText: { color: '#000', fontSize: 13, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingHorizontal: 14 },
  thumb: { width: 56, height: 56, borderRadius: 8, backgroundColor: C.input },
  rowText: { flex: 1 },
  title: { color: '#fff', fontSize: 14, fontWeight: '600' },
  sub: { color: C.muted, fontSize: 12, marginTop: 3 },
  empty: { color: '#999', textAlign: 'center', padding: 36 },
  badge: { position: 'absolute', top: 2, right: 2, color: '#fff', fontSize: 10, fontWeight: '800' },
});
