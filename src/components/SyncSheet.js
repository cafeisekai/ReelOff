import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { clearThumbs, thumbStats } from '../utils/thumbCache';

const formatBytes = (n) =>
  n < 1024 * 1024
    ? `${Math.max(1, Math.round(n / 1024))} KB`
    : `${(n / 1024 / 1024).toFixed(1)} MB`;

/**
 * Small sheet opened from the sync indicator: where the catalog stands and a way to
 * index everything again.
 */
export default function SyncSheet({ visible, sync, onClose }) {
  const percent = Math.floor((sync.fraction || 0) * 100);
  const [thumbs, setThumbs] = useState(null);
  useEffect(() => {
    if (visible)
      thumbStats()
        .then(setThumbs)
        .catch(() => setThumbs(null));
  }, [visible]);
  const status = sync.error
    ? 'Terhenti. Dilanjutkan otomatis nanti.'
    : sync.running && sync.pending
      ? `Mengindeks… ${percent}%`
      : sync.pending
        ? `Dijeda di ${percent}%. Lanjut saat app dibuka.`
        : 'Katalog lengkap dan terbaru.';

  const confirmReindex = () =>
    Alert.alert(
      'Indeks ulang',
      'Katalog dihapus dan dibuat ulang dari awal. Ini bisa memakan waktu untuk channel yang besar.',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Indeks ulang',
          style: 'destructive',
          onPress: () => {
            onClose();
            sync.reindex();
          },
        },
      ]
    );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.header}>
            <Ionicons name="albums-outline" size={20} color="#fff" />
            <Text style={styles.title}>Katalog Discord</Text>
          </View>
          <Text style={styles.status}>{status}</Text>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${sync.pending ? percent : 100}%` }]} />
          </View>
          <Text style={styles.detail}>
            {sync.items.toLocaleString('id-ID')} item · {sync.finished}/{sync.total} sumber
          </Text>
          <Text style={styles.hint}>
            Berjalan selama app terbuka dan dilanjutkan otomatis. Persennya perkiraan: Discord tidak
            memberi tahu jumlah pesan, jadi dihitung dari rentang waktu yang sudah dilewati.
          </Text>
          {thumbs && (
            <View style={styles.thumbRow}>
              <Text style={styles.detail}>
                Thumbnail pencarian: {thumbs.count.toLocaleString('id-ID')} gambar ·{' '}
                {formatBytes(thumbs.bytes)}
              </Text>
              {thumbs.count > 0 && (
                <TouchableOpacity
                  onPress={async () => {
                    await clearThumbs();
                    setThumbs({ count: 0, bytes: 0 });
                  }}>
                  <Text style={styles.link}>Hapus thumbnail</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
          <View style={styles.actions}>
            <TouchableOpacity style={styles.secondary} onPress={confirmReindex}>
              <Text style={styles.secondaryText}>Indeks ulang</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.primary} onPress={onClose}>
              <Text style={styles.primaryText}>Tutup</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 24 },
  sheet: {
    backgroundColor: '#151515',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  title: { color: '#fff', fontSize: 18, fontWeight: '700' },
  status: { color: '#fff', fontSize: 15, fontWeight: '600', marginBottom: 10 },
  track: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.12)' },
  fill: { height: '100%', borderRadius: 4, backgroundColor: '#fff' },
  detail: { color: '#aaa', fontSize: 13, marginTop: 10 },
  hint: { color: '#666', fontSize: 12, marginTop: 10, lineHeight: 17 },
  thumbRow: { marginTop: 14, gap: 6 },
  link: { color: '#8ea1ff', fontSize: 13, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  secondary: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#262626',
  },
  secondaryText: { color: '#ddd', fontWeight: '600' },
  primary: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  primaryText: { color: '#000', fontWeight: '700' },
});
