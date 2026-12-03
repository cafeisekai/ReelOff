import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  ToastAndroid,
  TouchableOpacity,
  View,
} from 'react-native';

import { useCollections } from '../hooks/useCollections';
import { MAX_NAME } from '../utils/collections';

/**
 * Bottom sheet: tick the collections a video should be in, or make a new one.
 * "Disukai" is the built-in likes collection (the heart button), so it is listed too.
 */
export default function CollectionSaveSheet({ visible, item, onClose }) {
  const { collections, containing, toggleIn, create } = useCollections();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');

  useEffect(() => {
    if (!visible) {
      setCreating(false);
      setName('');
    }
  }, [visible]);

  const inIds = item ? containing(item.id) : [];

  const toggle = (collection) => {
    if (!item) return;
    Haptics.selectionAsync();
    const was = inIds.includes(collection.id);
    toggleIn(collection.id, item);
    ToastAndroid.show(
      was ? `Dikeluarkan dari “${collection.name}”` : `Disimpan ke “${collection.name}”`,
      ToastAndroid.SHORT
    );
  };

  const submit = () => {
    if (!item || !name.trim()) return;
    const id = create(name, item);
    if (id) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      ToastAndroid.show(`Disimpan ke koleksi baru “${name.trim()}”`, ToastAndroid.SHORT);
      setCreating(false);
      setName('');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.header}>
            <Text style={styles.title}>Simpan ke koleksi</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={22} color="#aaa" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
            {collections.map((c) => {
              const checked = inIds.includes(c.id);
              return (
                <TouchableOpacity
                  key={c.id}
                  style={styles.row}
                  onPress={() => toggle(c)}
                  activeOpacity={0.7}>
                  <View style={[styles.rowIcon, c.builtin && styles.rowIconLiked]}>
                    <Ionicons
                      name={c.builtin ? 'heart' : 'bookmark'}
                      size={18}
                      color={c.builtin ? '#ff2a5f' : '#fff'}
                    />
                  </View>
                  <View style={styles.rowText}>
                    <Text style={styles.rowName} numberOfLines={1}>
                      {c.name}
                    </Text>
                    <Text style={styles.rowCount}>{c.keys.length} item</Text>
                  </View>
                  <Ionicons
                    name={checked ? 'checkmark-circle' : 'ellipse-outline'}
                    size={26}
                    color={checked ? '#34c759' : '#555'}
                  />
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {creating ? (
            <View style={styles.createRow}>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder="Nama koleksi"
                placeholderTextColor="#666"
                maxLength={MAX_NAME}
                autoFocus
                returnKeyType="done"
                onSubmitEditing={submit}
              />
              <TouchableOpacity
                style={[styles.createButton, !name.trim() && styles.createButtonOff]}
                onPress={submit}
                disabled={!name.trim()}>
                <Text style={styles.createButtonText}>Buat</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.newButton}
              onPress={() => setCreating(true)}
              activeOpacity={0.7}>
              <Ionicons name="add-circle-outline" size={22} color="#fff" />
              <Text style={styles.newButtonText}>Koleksi baru</Text>
            </TouchableOpacity>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#1c1c1e',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    paddingBottom: 28,
    maxHeight: '80%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: { color: '#fff', fontSize: 18, fontWeight: '700' },
  closeButton: { padding: 4, backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 15 },
  list: { flexGrow: 0 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 12 },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowIconLiked: { backgroundColor: 'rgba(255,42,95,0.14)' },
  rowText: { flex: 1 },
  rowName: { color: '#fff', fontSize: 16, fontWeight: '600' },
  rowCount: { color: '#888', fontSize: 12, marginTop: 2 },
  newButton: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  newButtonText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  createRow: { marginTop: 8, flexDirection: 'row', gap: 10, alignItems: 'center' },
  input: {
    flex: 1,
    color: '#fff',
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  createButton: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: '#ff2a5f',
  },
  createButtonOff: { opacity: 0.4 },
  createButtonText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
