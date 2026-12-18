import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { groupResults, searchEntries, searchThreads, sortResults } from '../utils/catalogSearch';
import { getThumb, peekThumb } from '../utils/thumbCache';

const MAX_RESULTS = 80;

// What the results are ordered by, and so the order they play in.
const SORTS = [
  { id: 'name', label: 'Nama (urut)' },
  { id: 'new', label: 'Terbaru' },
  { id: 'relevance', label: 'Relevan' },
];

const ICONS = {
  playlist: 'list',
  album: 'images-outline',
  video: 'play-circle-outline',
  image: 'image-outline',
};
const KIND_LABEL = { playlist: 'Playlist', album: 'Album', video: 'Video', image: 'Gambar' };

// Rows count as visible when a fifth of them is on screen; only those get a thumbnail.
const VIEWABILITY = { itemVisiblePercentThreshold: 20 };

/**
 * Thumbnail of a result: the saved small picture when there is one, fetched the first time
 * the row is on screen; the kind icon until then (and for good if there is none).
 */
function Thumb({ group, source, token, visible }) {
  const entry = group.entries[0];
  const [uri, setUri] = useState(() => peekThumb(entry.i));
  useEffect(() => {
    if (!visible || uri || !source) return undefined;
    let alive = true;
    getThumb(entry.i, entry, source, token).then((u) => alive && u && setUri(u));
    return () => {
      alive = false;
    };
  }, [visible, uri, entry, source, token]);
  return (
    <View style={styles.icon}>
      {uri ? (
        <>
          <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          <View style={styles.badge}>
            <Ionicons name={ICONS[group.type]} size={11} color="#fff" />
          </View>
        </>
      ) : (
        <Ionicons name={ICONS[group.type]} size={22} color="#fff" />
      )}
    </View>
  );
}

/**
 * Search over the local catalog: names of videos, numbered picture sets and threads. Parts
 * of one video (and numbered pictures) come out as one result. By default it looks only in
 * the channel that is playing (and its threads); "Semua channel" widens it.
 */
export default function SearchModal({
  visible,
  onClose,
  sources,
  channelId,
  loadEntries,
  token,
  busy,
  onOpenThread,
  onPlayResults,
}) {
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [scope, setScope] = useState('all');
  const [entries, setEntries] = useState(null); // null while loading
  const [sort, setSort] = useState('name');
  const [visibleKeys, setVisibleKeys] = useState(() => new Set());
  // FlatList wants this callback to stay the same function for its whole life.
  const onViewable = useRef(({ viewableItems }) => {
    setVisibleKeys(new Set(viewableItems.map((v) => v.key)));
  }).current;

  const channel = sources.find((s) => s.id === channelId && !s.parentId);
  const scoped = useMemo(
    () =>
      scope === 'channel' && channelId
        ? sources.filter((s) => s.id === channelId || s.parentId === channelId)
        : sources,
    [sources, scope, channelId]
  );
  const sourceById = useMemo(() => new Map(sources.map((s) => [s.id, s])), [sources]);

  // Each time the search opens: empty query, and the channel scope when a channel is playing.
  useEffect(() => {
    if (!visible) return;
    setQuery('');
    setDebounced('');
    setScope(channelId ? 'channel' : 'all');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query), 250);
    return () => clearTimeout(timer);
  }, [query]);

  // The catalog of the sources in scope is read when the search opens or the scope changes.
  useEffect(() => {
    if (!visible) {
      setEntries(null);
      return undefined;
    }
    let alive = true;
    setEntries(null);
    (async () => {
      const all = [];
      for (const source of scoped) {
        try {
          for (const e of await loadEntries(source.id)) {
            e.src = source.id;
            all.push(e);
          }
        } catch (_) {
          /* a source without a catalog yet */
        }
      }
      if (alive) setEntries(all);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, scoped]);

  // All results in the chosen order: this is also the order they are played in.
  const groups = useMemo(() => {
    if (!entries || !debounced.trim()) return [];
    return sortResults(groupResults(searchEntries(entries, debounced), entries), sort);
  }, [entries, debounced, sort]);

  const rows = useMemo(() => {
    if (!entries || !debounced.trim()) return [];
    const threads = searchThreads(
      scoped.filter((s) => s.parentId),
      debounced
    );
    const out = [];
    if (threads.length) {
      out.push({ key: 'h-threads', header: 'Thread' });
      threads.slice(0, 20).forEach((t) => out.push({ key: `t-${t.id}`, thread: t }));
    }
    if (groups.length) {
      out.push({ key: 'h-results', controls: true, count: groups.length });
      groups.slice(0, MAX_RESULTS).forEach((g) => out.push({ key: g.id, group: g }));
    }
    return out;
  }, [entries, debounced, scoped, groups]);

  const labelOf = (src) => {
    const s = sourceById.get(src);
    if (!s) return '';
    return s.parentId ? `#${s.parentName} › ${s.name}` : `#${s.name}`;
  };

  let message = null;
  if (entries === null) message = 'Memuat katalog…';
  else if (!entries.length) {
    message = 'Katalog masih kosong. Tunggu pengindeksan (indikator di kiri atas) selesai.';
  } else if (!debounced.trim()) message = 'Ketik nama video, album gambar, atau thread.';
  else if (!rows.length) message = 'Tidak ada hasil.';

  const renderRow = ({ item }) => {
    if (item.header) return <Text style={styles.header}>{item.header}</Text>;
    if (item.controls) {
      return (
        <View style={styles.controls}>
          <View style={styles.controlsTop}>
            <Text style={styles.headerInline}>Hasil ({item.count})</Text>
            <TouchableOpacity
              style={styles.playAll}
              onPress={() => onPlayResults(groups, groups[0].id, debounced)}
              activeOpacity={0.8}>
              <Ionicons name="play" size={14} color="#000" />
              <Text style={styles.playAllText}>Putar semua</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.sortRow}>
            {SORTS.map((s) => (
              <Pressable
                key={s.id}
                style={[styles.chip, sort === s.id && styles.chipActive]}
                onPress={() => setSort(s.id)}>
                <Text style={[styles.chipText, sort === s.id && styles.chipTextActive]}>
                  {s.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      );
    }
    if (item.thread) {
      const t = item.thread;
      return (
        <TouchableOpacity style={styles.row} onPress={() => onOpenThread(t)} activeOpacity={0.7}>
          <View style={styles.icon}>
            <Ionicons name="chatbubbles-outline" size={20} color="#8ea1ff" />
          </View>
          <View style={styles.rowText}>
            <Text style={styles.title} numberOfLines={1}>
              {t.name}
            </Text>
            <Text style={styles.sub} numberOfLines={1}>
              Thread · #{t.parentName}
            </Text>
          </View>
        </TouchableOpacity>
      );
    }
    const g = item.group;
    const sub =
      g.type === 'playlist'
        ? `Playlist · ${g.count} part`
        : g.type === 'album'
          ? `Album · ${g.count} gambar`
          : KIND_LABEL[g.type];
    return (
      <TouchableOpacity
        style={styles.row}
        onPress={() => onPlayResults(groups, g.id, debounced)}
        activeOpacity={0.7}>
        <Thumb
          group={g}
          source={sourceById.get(g.src)}
          token={token}
          visible={visibleKeys.has(item.key)}
        />
        <View style={styles.rowText}>
          <Text style={styles.title} numberOfLines={2}>
            {g.title}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {sub} · {labelOf(g.src)}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right', 'bottom']}>
          <View style={styles.bar}>
            <TouchableOpacity style={styles.back} onPress={onClose} hitSlop={8}>
              <Ionicons name="chevron-down" size={22} color="#fff" />
            </TouchableOpacity>
            <View style={styles.inputWrap}>
              <Ionicons name="search" size={16} color="#888" />
              <TextInput
                style={styles.input}
                value={query}
                onChangeText={setQuery}
                placeholder="Cari video, album, thread"
                placeholderTextColor="#666"
                autoFocus
                autoCorrect={false}
                returnKeyType="search"
              />
              {!!query && (
                <Pressable onPress={() => setQuery('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={18} color="#888" />
                </Pressable>
              )}
            </View>
          </View>

          <View style={styles.chips}>
            {channel && (
              <Pressable
                style={[styles.chip, scope === 'channel' && styles.chipActive]}
                onPress={() => setScope('channel')}>
                <Text style={[styles.chipText, scope === 'channel' && styles.chipTextActive]}>
                  #{channel.name}
                </Text>
              </Pressable>
            )}
            <Pressable
              style={[styles.chip, scope === 'all' && styles.chipActive]}
              onPress={() => setScope('all')}>
              <Text style={[styles.chipText, scope === 'all' && styles.chipTextActive]}>
                Semua channel
              </Text>
            </Pressable>
          </View>

          {message ? (
            <View style={styles.center}>
              {entries === null && <ActivityIndicator color="#fff" />}
              <Text style={styles.centerText}>{message}</Text>
            </View>
          ) : (
            <FlatList
              data={rows}
              keyExtractor={(r) => r.key}
              renderItem={renderRow}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 24 }}
              extraData={visibleKeys}
              onViewableItemsChanged={onViewable}
              viewabilityConfig={VIEWABILITY}
            />
          )}

          {busy && (
            <View style={styles.busy} pointerEvents="auto">
              <ActivityIndicator size="large" color="#fff" />
              <Text style={styles.centerText}>Membuka…</Text>
            </View>
          )}
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 8,
  },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(30,30,30,0.7)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  inputWrap: {
    flex: 1,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: '#1a1a1a',
  },
  input: { flex: 1, color: '#fff', fontSize: 15, paddingVertical: 0 },
  chips: { flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingVertical: 12 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: '#1a1a1a',
  },
  chipActive: { backgroundColor: '#fff' },
  chipText: { color: '#aaa', fontSize: 13, fontWeight: '600' },
  chipTextActive: { color: '#000' },
  header: {
    color: '#666',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 6,
  },
  controls: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 4 },
  controlsTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerInline: { color: '#666', fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  playAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: '#fff',
  },
  playAllText: { color: '#000', fontSize: 13, fontWeight: '800' },
  sortRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  icon: {
    width: 56,
    height: 56,
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1a1a1a',
  },
  badge: {
    position: 'absolute',
    right: 3,
    bottom: 3,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  rowText: { flex: 1 },
  title: { color: '#fff', fontSize: 15, fontWeight: '600' },
  sub: { color: '#888', fontSize: 12, marginTop: 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 36, gap: 14 },
  centerText: { color: '#999', fontSize: 14, lineHeight: 21, textAlign: 'center' },
  busy: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
});
