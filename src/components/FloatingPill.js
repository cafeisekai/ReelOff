import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  TouchableOpacity,
  Alert,
  Modal,
  Text,
  Pressable,
  Share,
  ActivityIndicator,
  ToastAndroid,
} from 'react-native';

import ChoiceDialog from './ChoiceDialog';
import CollectionSaveSheet from './CollectionSaveSheet';
import { useCollections } from '../hooks/useCollections';
import { enqueue } from '../utils/downloadManager';

const formatSize = (bytes) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(2).replace('.', ',')} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export default function FloatingPill({
  activeAsset,
  onDeleteVideo,
  collectionName = null,
  getSlideIndex,
  getParts,
}) {
  const { likedKeys, savedKeys, toggleLike } = useCollections();
  const [modalVisible, setModalVisible] = useState(false);
  const [saveVisible, setSaveVisible] = useState(false);
  const [choice, setChoice] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const isFavorited = activeAsset ? likedKeys.has(activeAsset.id) : false;
  const isSaved = activeAsset ? savedKeys.has(activeAsset.id) : false;

  // Heart = "Disukai" collection (saved on the phone, survives closing the app).
  const handleFavorite = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (!activeAsset || activeAsset.stub) return;
    toggleLike(activeAsset);
  };

  const handleSave = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (activeAsset && !activeAsset.stub) setSaveVisible(true);
  };

  const handleShare = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!activeAsset || !activeAsset.uri) return;

    const message = `${activeAsset.filename}\n${activeAsset.originalUri || activeAsset.uri}`;
    Share.share({ message }).catch(() => {});
  };

  // What the download manager needs to know about a file.
  const fileOf = (m, asset) => ({
    uri: m.originalUri || m.uri,
    id: m.id,
    filename: m.filename,
    kind: asset.kind === 'video' ? 'video' : 'image',
    size: m.size,
  });

  // Hands the files to the download manager and closes this pop-up at once; the progress
  // shows on the main screen and in the notification.
  const startDownload = (files, title) => {
    setSaveVisible(false);
    setModalVisible(false);
    enqueue({ title, files }).catch((err) =>
      Alert.alert('Gagal memulai unduhan', err?.message || String(err))
    );
    ToastAndroid.show(
      files.length > 1 ? `${files.length} file masuk antrean unduhan` : 'Unduhan dimulai',
      ToastAndroid.SHORT
    );
  };

  const handleInfo = () => {
    if (!activeAsset || activeAsset.stub) return;
    const images = activeAsset.images;
    const at =
      images?.length > 1 ? Math.min(Math.max(getSlideIndex?.() ?? 0, 0), images.length - 1) : 0;
    const m = images?.length > 1 ? images[at] : activeAsset;
    const pixels = m.width && m.height ? `${m.width} × ${m.height} px` : 'tidak diketahui';
    const bytes = m.size ? formatSize(m.size) : 'tidak diketahui';
    Alert.alert(
      activeAsset.kind === 'video' ? 'Info video' : 'Info gambar',
      `${m.filename || ''}\n\nUkuran piksel: ${pixels}\nUkuran file: ${bytes}`
    );
  };

  const handleSaveToGallery = async () => {
    if (!activeAsset || isSaving) return;
    if (activeAsset.stub || (!activeAsset.uri && !activeAsset.images?.length)) {
      ToastAndroid.show('Belum siap, coba sebentar lagi', ToastAndroid.SHORT);
      return;
    }
    const self = fileOf(activeAsset, activeAsset);
    const name = activeAsset.filename || 'Unduhan';

    // An album of pictures: this slide, or all of them.
    const images = activeAsset.images;
    if (images?.length > 1) {
      const at = Math.min(Math.max(getSlideIndex?.() ?? 0, 0), images.length - 1);
      setModalVisible(false);
      setChoice({
        title: 'Unduh',
        message: `Slide ${at + 1} dari ${images.length}`,
        options: [
          {
            text: `Slide ini (${at + 1}/${images.length})`,
            onPress: () =>
              startDownload([fileOf(images[at], activeAsset)], images[at].filename || name),
          },
          {
            text: `Seluruh album (${images.length} gambar)`,
            onPress: () =>
              startDownload(
                images.map((im) => fileOf(im, activeAsset)),
                `Album · ${images.length} gambar`
              ),
          },
        ],
      });
      return;
    }

    // A video that is a part of a series: this part, or every part.
    if (activeAsset.kind === 'video' && activeAsset.partStrong && getParts) {
      setIsSaving(true);
      let parts = [];
      try {
        parts = await getParts(activeAsset);
      } catch (_) {
        parts = [];
      } finally {
        setIsSaving(false);
      }
      if (parts.length > 1) {
        setModalVisible(false);
        setChoice({
          title: 'Unduh',
          message: `Video ini terdiri dari ${parts.length} part. Mengunduh semuanya bisa memakan banyak kuota dan ruang.`,
          options: [
            {
              text: `Semua part (${parts.length})`,
              onPress: () =>
                startDownload(
                  parts.map((p) => fileOf(p, p)),
                  `Video · ${parts.length} part`
                ),
            },
            { text: 'Part ini saja', onPress: () => startDownload([self], name) },
          ],
        });
        return;
      }
    }

    startDownload([self], name);
  };

  const handleDelete = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (!activeAsset) return;

    setModalVisible(false);
    onDeleteVideo?.(activeAsset.id);
    // Di dalam koleksi hanya dikeluarkan; di feed hanya disembunyikan. Media tidak dihapus.
    ToastAndroid.show(
      collectionName ? `Dikeluarkan dari “${collectionName}”` : 'Disembunyikan dari feed',
      ToastAndroid.SHORT
    );
  };

  const handleOptions = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!activeAsset) return;
    setModalVisible(true);
  };

  return (
    <>
      <View style={styles.pillContainer}>
        <View style={styles.pill}>
          <TouchableOpacity style={styles.iconButton} onPress={handleFavorite} activeOpacity={0.6}>
            <Ionicons
              name={isFavorited ? 'heart' : 'heart-outline'}
              size={34}
              color={isFavorited ? '#ff2a5f' : '#fff'}
              style={styles.iconShadow}
            />
          </TouchableOpacity>

          <TouchableOpacity style={styles.iconButton} onPress={handleSave} activeOpacity={0.6}>
            <Ionicons
              name={isSaved ? 'bookmark' : 'bookmark-outline'}
              size={31}
              color={isSaved ? '#ffcc00' : '#fff'}
              style={styles.iconShadow}
            />
          </TouchableOpacity>

          <TouchableOpacity style={styles.iconButton} onPress={handleShare} activeOpacity={0.6}>
            <Ionicons name="paper-plane-outline" size={30} color="#fff" style={styles.iconShadow} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.iconButton} onPress={handleOptions} activeOpacity={0.6}>
            <Ionicons name="ellipsis-horizontal" size={30} color="#fff" style={styles.iconShadow} />
          </TouchableOpacity>
        </View>
      </View>

      <ChoiceDialog choice={choice} onClose={() => setChoice(null)} />
      <CollectionSaveSheet
        visible={saveVisible}
        item={activeAsset}
        onClose={() => setSaveVisible(false)}
      />

      {/* Custom Video Details Modal */}
      <Modal
        animationType="fade"
        transparent
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setModalVisible(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Detail Media</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.closeButton}>
                <Ionicons name="close" size={24} color="#aaa" />
              </TouchableOpacity>
            </View>

            {/* Filename as prominent heading */}
            <View style={styles.filenameSection}>
              <Text style={styles.filename} numberOfLines={3}>
                {activeAsset ? activeAsset.filename : 'Unknown'}
              </Text>
            </View>

            {/* Metadata rows */}
            <View style={styles.metadataRow}>
              <Ionicons name="cloud-outline" size={20} color="#e0457b" style={styles.metaIcon} />
              <View style={styles.metaTextContainer}>
                <Text style={styles.metaLabel}>Dari ReelOFF</Text>
                <Text style={styles.metaValue}>{activeAsset?.channelName}</Text>
              </View>
            </View>

            {/* Action buttons */}
            <View style={styles.actionsSection}>
              <TouchableOpacity
                style={[styles.actionButton, styles.actionButtonNeutral]}
                onPress={handleSaveToGallery}
                disabled={isSaving}
                activeOpacity={0.7}>
                {isSaving ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Ionicons name="download-outline" size={20} color="#fff" />
                )}
                <Text style={[styles.actionButtonText, { color: '#fff' }]}>
                  {isSaving ? 'Menyiapkan...' : 'Unduh'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionButton, styles.actionButtonNeutral]}
                onPress={handleInfo}
                activeOpacity={0.7}>
                <Ionicons name="information-circle-outline" size={20} color="#fff" />
                <Text style={[styles.actionButtonText, { color: '#fff' }]}>Info file</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionButton, styles.actionButtonDelete]}
                onPress={handleDelete}
                activeOpacity={0.7}>
                <Ionicons
                  name={collectionName ? 'bookmark-outline' : 'eye-off-outline'}
                  size={20}
                  color="#ff3b30"
                />
                <Text style={styles.actionButtonText}>
                  {collectionName ? 'Keluarkan dari koleksi' : 'Sembunyikan dari Feed'}
                </Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  // TikTok-style rail: plain icons stacked on the right edge, above the seek bar.
  pillContainer: {
    position: 'absolute',
    right: 6,
    bottom: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    flexDirection: 'column',
    alignItems: 'center',
    gap: 18,
  },
  iconShadow: {
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  iconButton: {
    width: 52,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Custom Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '85%',
    backgroundColor: '#1c1c1e',
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 15,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
    paddingBottom: 15,
  },
  modalTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  closeButton: {
    padding: 4,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 15,
  },
  metadataRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 20,
  },
  metaIcon: {
    marginTop: 2,
    marginRight: 15,
  },
  metaTextContainer: {
    flex: 1,
  },
  metaLabel: {
    color: '#777',
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 4,
    fontWeight: '600',
  },
  metaValue: {
    color: '#ddd',
    fontSize: 16,
    lineHeight: 22,
  },
  filenameSection: {
    marginBottom: 20,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  filename: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 24,
  },
  actionsSection: {
    marginTop: 20,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.05)',
    gap: 10,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    gap: 8,
  },
  actionButtonDelete: {
    backgroundColor: 'rgba(255, 59, 48, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 59, 48, 0.2)',
  },
  actionButtonNeutral: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  actionButtonText: {
    color: '#ff3b30',
    fontSize: 16,
    fontWeight: '600',
  },
});
