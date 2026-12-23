import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  ToastAndroid,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useCollections } from '../hooks/useCollections';
import { MAX_NAME } from '../utils/collections';

const SOURCE_ICON = {
  discord: 'logo-discord',
  pikpak: 'cloud',
  cloud: 'cloud-outline',
  gallery: 'phone-portrait-outline',
};

/** Small picture of a saved video; falls back to an icon when the link has expired. */
function Thumb({ record, style, iconSize = 22 }) {
  const [failed, setFailed] = useState(false);
  const uri = record?.thumb;
  if (!uri || failed) {
    return (
      <View style={[styles.thumbFallback, style]}>
        <Ionicons
          name={SOURCE_ICON[record?.source] || 'film-outline'}
          size={iconSize}
          color="rgba(255,255,255,0.45)"
        />
      </View>
    );
  }
  return (
    <Image source={{ uri }} style={style} resizeMode="cover" onError={() => setFailed(true)} />
  );
}

/**
 * Full-screen "Koleksi": list of collections → tap one to see (and manage) what is inside →
 * "Putar" plays it as a feed. Likes ("Disukai") is the first, built-in collection.
 */
export default function CollectionsModal({ visible, onClose, onPlay }) {
  const { collections, recordsOf, create, rename, remove, move, removeItem } = useCollections();
  const { width } = useWindowDimensions();
  const [openId, setOpenId] = useState(null);
  const [menuFor, setMenuFor] = useState(null); // collection whose action menu is open
  const [prompt, setPrompt] = useState(null); // { mode: 'create' | 'rename', id?, value }

  useEffect(() => {
    if (!visible) {
      setOpenId(null);
      setMenuFor(null);
      setPrompt(null);
    }
  }, [visible]);

  const open = collections.find((c) => c.id === openId) || null;
  // If the open collection was deleted, fall back to the list.
  useEffect(() => {
    if (openId && !open) setOpenId(null);
  }, [openId, open]);

  const records = open ? recordsOf(open.id) : [];
  const cell = Math.floor((width - 32 - 12) / 3);

  const confirmDelete = (c) =>
    Alert.alert(
      `Hapus koleksi “${c.name}”?`,
      'Hanya koleksinya yang dihapus. Video aslinya tidak terhapus.',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: () => {
            remove(c.id);
            ToastAndroid.show('Koleksi dihapus', ToastAndroid.SHORT);
          },
        },
      ]
    );

  const confirmRemoveItem = (rec) =>
    Alert.alert('Keluarkan dari koleksi?', rec.filename || 'Video ini', [
      { text: 'Batal', style: 'cancel' },
      { text: 'Keluarkan', style: 'destructive', onPress: () => removeItem(open.id, rec.key) },
    ]);

  const submitPrompt = () => {
    if (!prompt || !prompt.value.trim()) return;
    if (prompt.mode === 'create') create(prompt.value);
    else rename(prompt.id, prompt.value);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setPrompt(null);
  };

  const menuActions = menuFor
    ? [
        {
          icon: 'create-outline',
          label: 'Ubah nama',
          run: () => setPrompt({ mode: 'rename', id: menuFor.id, value: menuFor.name }),
        },
        { icon: 'arrow-up-outline', label: 'Geser ke atas', run: () => move(menuFor.id, -1) },
        { icon: 'arrow-down-outline', label: 'Geser ke bawah', run: () => move(menuFor.id, 1) },
        {
          icon: 'trash-outline',
          label: 'Hapus koleksi',
          danger: true,
          run: () => confirmDelete(menuFor),
        },
      ]
    : [];

  // ------------------------------------------------------------------ list
  const renderList = () => (
    <>
      <View style={styles.header}>
        <Text style={styles.title}>Koleksi</Text>
        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.iconButton}
            onPress={() => setPrompt({ mode: 'create', value: '' })}>
            <Ionicons name="add" size={24} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconButton} onPress={onClose}>
            <Ionicons name="close" size={22} color="#aaa" />
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={collections}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ padding: 16, paddingTop: 4 }}
        ListFooterComponent={
          <Text style={styles.hint}>
            Tombol hati menyimpan ke “Disukai”. Tombol penanda buku di bawah video menyimpan ke
            koleksi mana pun. Tekan lama sebuah koleksi untuk mengubah nama, mengurutkan, atau
            menghapusnya.
          </Text>
        }
        renderItem={({ item: c }) => {
          const first = recordsOf(c.id)[0];
          return (
            <TouchableOpacity
              style={styles.card}
              activeOpacity={0.75}
              onPress={() => setOpenId(c.id)}
              onLongPress={() => !c.builtin && setMenuFor(c)}>
              <Thumb record={first} style={styles.cover} />
              <View style={styles.cardText}>
                <View style={styles.cardTitleRow}>
                  {c.builtin && <Ionicons name="heart" size={15} color="#ff2a5f" />}
                  <Text style={styles.cardName} numberOfLines={1}>
                    {c.name}
                  </Text>
                </View>
                <Text style={styles.cardCount}>{c.keys.length} item</Text>
              </View>
              {!c.builtin && (
                <TouchableOpacity style={styles.moreButton} onPress={() => setMenuFor(c)}>
                  <Ionicons name="ellipsis-vertical" size={20} color="#aaa" />
                </TouchableOpacity>
              )}
              <Ionicons name="chevron-forward" size={20} color="#555" />
            </TouchableOpacity>
          );
        }}
      />
    </>
  );

  // ---------------------------------------------------------------- detail
  const renderDetail = () => (
    <>
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconButton} onPress={() => setOpenId(null)}>
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>
        <Text style={[styles.title, styles.detailTitle]} numberOfLines={1}>
          {open.name}
        </Text>
        <View style={styles.headerRight}>
          {!open.builtin && (
            <TouchableOpacity style={styles.iconButton} onPress={() => setMenuFor(open)}>
              <Ionicons name="ellipsis-vertical" size={20} color="#fff" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {records.length > 0 && (
        <TouchableOpacity
          style={styles.playAll}
          activeOpacity={0.8}
          onPress={() => onPlay(open.id, null)}>
          <Ionicons name="play" size={18} color="#fff" />
          <Text style={styles.playAllText}>Putar semua · {records.length} item</Text>
        </TouchableOpacity>
      )}

      {records.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="bookmarks-outline" size={44} color="#444" />
          <Text style={styles.emptyText}>
            Belum ada isinya. Simpan video dengan tombol {open.builtin ? 'hati' : 'penanda buku'} di
            bawah video.
          </Text>
        </View>
      ) : (
        <FlatList
          data={records}
          key="grid"
          numColumns={3}
          keyExtractor={(r) => r.key}
          contentContainerStyle={{ padding: 16, paddingTop: 8 }}
          columnWrapperStyle={{ gap: 6, marginBottom: 6 }}
          ListFooterComponent={
            <Text style={styles.hint}>
              Ketuk untuk memutar dari video itu. Tekan lama untuk mengeluarkan.
            </Text>
          }
          renderItem={({ item: r }) => (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => onPlay(open.id, r.key)}
              onLongPress={() => confirmRemoveItem(r)}>
              <Thumb record={r} style={{ width: cell, height: cell * 1.6, borderRadius: 8 }} />
              <View style={styles.badge}>
                <Ionicons name={SOURCE_ICON[r.source] || 'film-outline'} size={11} color="#fff" />
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </>
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={() => (open ? setOpenId(null) : onClose())}>
      <View style={styles.root}>
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right', 'bottom']}>
          {open ? renderDetail() : renderList()}
        </SafeAreaView>

        {/* Action menu for a custom collection */}
        <Modal
          visible={!!menuFor}
          transparent
          animationType="fade"
          onRequestClose={() => setMenuFor(null)}>
          <Pressable style={styles.backdrop} onPress={() => setMenuFor(null)}>
            <Pressable style={styles.menu} onPress={(e) => e.stopPropagation()}>
              <Text style={styles.menuTitle} numberOfLines={1}>
                {menuFor?.name}
              </Text>
              {menuActions.map((a) => (
                <TouchableOpacity
                  key={a.label}
                  style={styles.menuRow}
                  onPress={() => {
                    setMenuFor(null);
                    a.run();
                  }}>
                  <Ionicons name={a.icon} size={20} color={a.danger ? '#ff3b30' : '#fff'} />
                  <Text style={[styles.menuLabel, a.danger && { color: '#ff3b30' }]}>
                    {a.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </Pressable>
          </Pressable>
        </Modal>

        {/* Name entry: create / rename */}
        <Modal
          visible={!!prompt}
          transparent
          animationType="fade"
          onRequestClose={() => setPrompt(null)}>
          <Pressable style={styles.backdrop} onPress={() => setPrompt(null)}>
            <Pressable style={styles.menu} onPress={(e) => e.stopPropagation()}>
              <Text style={styles.menuTitle}>
                {prompt?.mode === 'rename' ? 'Ubah nama koleksi' : 'Koleksi baru'}
              </Text>
              <TextInput
                style={styles.input}
                value={prompt?.value || ''}
                onChangeText={(value) => setPrompt((p) => ({ ...p, value }))}
                placeholder="Nama koleksi"
                placeholderTextColor="#666"
                maxLength={MAX_NAME}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={submitPrompt}
              />
              <View style={styles.promptButtons}>
                <TouchableOpacity style={styles.promptCancel} onPress={() => setPrompt(null)}>
                  <Text style={styles.promptCancelText}>Batal</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.promptOk, !prompt?.value?.trim() && { opacity: 0.4 }]}
                  disabled={!prompt?.value?.trim()}
                  onPress={submitPrompt}>
                  <Text style={styles.promptOkText}>Simpan</Text>
                </TouchableOpacity>
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b0b0d' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerRight: { flexDirection: 'row', gap: 8, minWidth: 44, justifyContent: 'flex-end' },
  title: { color: '#fff', fontSize: 22, fontWeight: '800' },
  detailTitle: { flex: 1, fontSize: 19, marginHorizontal: 10 },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 10,
    marginBottom: 10,
    borderRadius: 16,
    backgroundColor: '#161619',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  cover: { width: 58, height: 58, borderRadius: 12 },
  thumbFallback: {
    backgroundColor: '#1d1d22',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  cardText: { flex: 1 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardName: { color: '#fff', fontSize: 17, fontWeight: '700', flexShrink: 1 },
  cardCount: { color: '#888', fontSize: 13, marginTop: 3 },
  moreButton: { padding: 6 },
  hint: {
    color: '#666',
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 12,
    paddingHorizontal: 10,
  },
  playAll: {
    marginHorizontal: 16,
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: '#ff2a5f',
  },
  playAllText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 14 },
  emptyText: { color: '#777', fontSize: 14, lineHeight: 21, textAlign: 'center' },
  badge: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  menu: { width: '100%', maxWidth: 360, backgroundColor: '#1c1c1e', borderRadius: 20, padding: 18 },
  menuTitle: { color: '#fff', fontSize: 17, fontWeight: '700', marginBottom: 10 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 13 },
  menuLabel: { color: '#fff', fontSize: 16, fontWeight: '600' },
  input: {
    color: '#fff',
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  promptButtons: { flexDirection: 'row', gap: 10, marginTop: 14 },
  promptCancel: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  promptCancelText: { color: '#fff', fontWeight: '700' },
  promptOk: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: '#ff2a5f',
  },
  promptOkText: { color: '#fff', fontWeight: '800' },
});
