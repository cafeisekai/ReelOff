import { Ionicons } from '@expo/vector-icons';
import { cacheDirectory, deleteAsync, downloadAsync } from 'expo-file-system/legacy';
import * as Haptics from 'expo-haptics';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import React, { useRef, useState } from 'react';
import {
  StyleSheet,
  View,
  TouchableOpacity,
  Alert,
  Modal,
  Text,
  Pressable,
  Share,
  Linking,
  ActivityIndicator,
  ToastAndroid,
} from 'react-native';

import CollectionSaveSheet from './CollectionSaveSheet';
import { useCollections } from '../hooks/useCollections';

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
  const [isSaving, setIsSaving] = useState(false);
  const [progress, setProgress] = useState(null); // { done, total } while several files download
  const cancelRef = useRef(false);
  const isDiscord = activeAsset?.source === 'discord';
  const isPikpak = activeAsset?.source === 'pikpak';
  const isRemote = isDiscord || isPikpak;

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

    if (isRemote) {
      // Discord: share the message link instead of a signed CDN URL that expires in ~24h.
      // PikPak: only a temporary signed link exists, so share that with the name.
      const message = isDiscord
        ? activeAsset.messageUrl || activeAsset.uri
        : `${activeAsset.filename}\n${activeAsset.uri}`;
      Share.share({ message }).catch(() => {});
      return;
    }

    try {
      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        let fileUri = activeAsset.uri;
        if (!fileUri.startsWith('file://')) {
          const assetInfo = await MediaLibrary.getAssetInfoAsync(activeAsset.id);
          fileUri = assetInfo.localUri || assetInfo.uri;
        }
        await Sharing.shareAsync(fileUri, {
          dialogTitle: 'Share from ReelOFF',
        });
      } else {
        Alert.alert('Sharing not available', 'Your device does not support native sharing.');
      }
    } catch (err) {
      Alert.alert('Share Error', err.message);
    }
  };

  // Downloads one file to the cache, puts it in the gallery, and removes the temporary copy.
  const saveOne = async ({ uri, id, filename }) => {
    let localUri = null;
    try {
      const safeName = (filename || 'discord-media').replace(/[^\w.-]+/g, '_');
      const target = `${cacheDirectory}${id}-${safeName}`;
      const result = await downloadAsync(uri, target);
      if (result.status !== 200) throw new Error(`Download gagal (HTTP ${result.status})`);
      localUri = result.uri;
      await MediaLibrary.saveToLibraryAsync(localUri);
    } finally {
      if (localUri) deleteAsync(localUri, { idempotent: true }).catch(() => {});
    }
  };

  // Saves a list of files one after the other, with progress; tapping the button while it
  // runs cancels (what is already saved stays).
  const saveList = async (files) => {
    const perm = await MediaLibrary.requestPermissionsAsync();
    if (perm.status !== 'granted') {
      Alert.alert('Izin dibutuhkan', 'Izinkan akses galeri untuk menyimpan media.');
      return;
    }
    cancelRef.current = false;
    setIsSaving(true);
    let saved = 0;
    let lastError = null;
    try {
      for (let i = 0; i < files.length; i++) {
        if (cancelRef.current) break;
        setProgress(files.length > 1 ? { done: i, total: files.length } : null);
        try {
          await saveOne(files[i]);
          saved += 1;
        } catch (err) {
          lastError = err;
        }
      }
    } finally {
      setProgress(null);
      setIsSaving(false);
    }
    if (saved === 0 && lastError) Alert.alert('Gagal menyimpan', lastError.message);
    else if (cancelRef.current) {
      ToastAndroid.show(`Dibatalkan, ${saved} tersimpan di galeri`, ToastAndroid.SHORT);
    } else if (saved < files.length) {
      ToastAndroid.show(`${saved} dari ${files.length} tersimpan di galeri`, ToastAndroid.LONG);
    } else {
      ToastAndroid.show(
        saved > 1 ? `${saved} file tersimpan di galeri` : 'Tersimpan di galeri',
        ToastAndroid.SHORT
      );
    }
  };

  // The size of the file as Discord holds it, to compare with the original on the phone or
  // computer: the same pixels and file size mean nothing was compressed on the way.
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
      `${m.filename || ''}\n\nUkuran piksel: ${pixels}\nUkuran file: ${bytes}\n\nIni file yang tersimpan di Discord, dan itulah yang dibuka aplikasi (bukan versi yang dikecilkan). Bandingkan dengan file asli kamu: kalau piksel dan ukuran filenya sama, Discord tidak mengompresnya.`
    );
  };

  const handleSaveToGallery = async () => {
    if (!activeAsset) return;
    if (isSaving) {
      // A running multi-file download: tapping again cancels it.
      if (progress) cancelRef.current = true;
      return;
    }
    if (activeAsset.stub || (!activeAsset.uri && !activeAsset.images?.length)) {
      ToastAndroid.show('Belum siap, coba sebentar lagi', ToastAndroid.SHORT);
      return;
    }
    const self = { uri: activeAsset.uri, id: activeAsset.id, filename: activeAsset.filename };

    // An album of pictures: this slide, or all of them.
    const images = activeAsset.images;
    if (images?.length > 1) {
      const at = Math.min(Math.max(getSlideIndex?.() ?? 0, 0), images.length - 1);
      const toFile = (im) => ({ uri: im.uri, id: im.id, filename: im.filename });
      Alert.alert('Simpan ke galeri', `Slide ${at + 1} dari ${images.length}`, [
        { text: 'Batal', style: 'cancel' },
        {
          text: `Slide ini (${at + 1}/${images.length})`,
          onPress: () => saveList([toFile(images[at])]),
        },
        {
          text: `Seluruh album (${images.length} gambar)`,
          onPress: () => saveList(images.map(toFile)),
        },
      ]);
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
        Alert.alert(
          'Simpan ke galeri',
          `Video ini terdiri dari ${parts.length} part. Mengunduh semuanya bisa memakan banyak kuota dan ruang.`,
          [
            { text: 'Batal', style: 'cancel' },
            { text: 'Part ini saja', onPress: () => saveList([self]) },
            {
              text: `Semua part (${parts.length})`,
              onPress: () =>
                saveList(parts.map((p) => ({ uri: p.uri, id: p.id, filename: p.filename }))),
            },
          ]
        );
        return;
      }
    }

    saveList([self]);
  };

  const handleDelete = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (!activeAsset) return;

    if (collectionName) {
      // Inside a collection this only takes the video out of the collection; the
      // original (gallery file, Discord message, PikPak file) is never touched.
      setModalVisible(false);
      onDeleteVideo?.(activeAsset.id);
      ToastAndroid.show(`Dikeluarkan dari “${collectionName}”`, ToastAndroid.SHORT);
      return;
    }

    if (isRemote) {
      // Remote media can't be deleted from here — just hide it from this feed.
      setModalVisible(false);
      onDeleteVideo?.(activeAsset.id);
      ToastAndroid.show('Disembunyikan dari feed', ToastAndroid.SHORT);
      return;
    }

    Alert.alert('Delete Video?', `Are you sure you want to delete "${activeAsset.filename}"?`, [
      { text: 'Cancel', onPress: () => {} },
      {
        text: 'Delete',
        onPress: async () => {
          try {
            setModalVisible(false);
            await MediaLibrary.deleteAssetsAsync([activeAsset.id]);
            onDeleteVideo?.(activeAsset.id);
          } catch (err) {
            Alert.alert('Delete Error', err.message);
          }
        },
        style: 'destructive',
      },
    ]);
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
              <Text style={styles.modalTitle}>{isRemote ? 'Detail Media' : 'Video Details'}</Text>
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
            {isPikpak ? (
              <View style={styles.metadataRow}>
                <Ionicons name="cloud" size={20} color="#ff8a3d" style={styles.metaIcon} />
                <View style={styles.metaTextContainer}>
                  <Text style={styles.metaLabel}>Dari PikPak</Text>
                  <Text style={styles.metaValue} numberOfLines={2}>
                    {activeAsset.filename}
                  </Text>
                  <Text style={[styles.metaValue, { color: '#888', fontSize: 13 }]}>
                    Folder: {activeAsset.channelName}
                  </Text>
                </View>
              </View>
            ) : isDiscord ? (
              <View style={styles.metadataRow}>
                <Ionicons name="logo-discord" size={20} color="#5865F2" style={styles.metaIcon} />
                <View style={styles.metaTextContainer}>
                  <Text style={styles.metaLabel}>Dari Discord</Text>
                  <Text style={styles.metaValue}>
                    @{activeAsset.author} · #{activeAsset.channelName}
                  </Text>
                  {!!activeAsset.timestamp && (
                    <Text style={[styles.metaValue, { color: '#888', fontSize: 13 }]}>
                      {new Date(activeAsset.timestamp).toLocaleString('id-ID')}
                    </Text>
                  )}
                </View>
              </View>
            ) : (
              <View style={styles.metadataRow}>
                <Ionicons
                  name="shield-checkmark-outline"
                  size={20}
                  color="#4caf50"
                  style={styles.metaIcon}
                />
                <View style={styles.metaTextContainer}>
                  <Text style={styles.metaLabel}>Status</Text>
                  <Text style={[styles.metaValue, { color: '#4caf50' }]}>
                    Safely stored offline
                  </Text>
                </View>
              </View>
            )}

            {/* Action buttons */}
            <View style={styles.actionsSection}>
              {isRemote && (
                <>
                  <TouchableOpacity
                    style={[styles.actionButton, styles.actionButtonNeutral]}
                    onPress={handleSaveToGallery}
                    disabled={isSaving && !progress}
                    activeOpacity={0.7}>
                    {isSaving ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Ionicons name="download-outline" size={20} color="#fff" />
                    )}
                    <Text style={[styles.actionButtonText, { color: '#fff' }]}>
                      {progress
                        ? `Mengunduh ${progress.done + 1}/${progress.total} · ketuk untuk batal`
                        : isSaving
                          ? 'Mengunduh...'
                          : 'Simpan ke Galeri'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionButton, styles.actionButtonNeutral]}
                    onPress={handleInfo}
                    activeOpacity={0.7}>
                    <Ionicons name="information-circle-outline" size={20} color="#fff" />
                    <Text style={[styles.actionButtonText, { color: '#fff' }]}>Info file</Text>
                  </TouchableOpacity>
                  {isDiscord && (
                    <TouchableOpacity
                      style={[styles.actionButton, styles.actionButtonNeutral]}
                      onPress={() =>
                        activeAsset.messageUrl && Linking.openURL(activeAsset.messageUrl)
                      }
                      activeOpacity={0.7}>
                      <Ionicons name="open-outline" size={20} color="#fff" />
                      <Text style={[styles.actionButtonText, { color: '#fff' }]}>
                        Buka di Discord
                      </Text>
                    </TouchableOpacity>
                  )}
                </>
              )}
              <TouchableOpacity
                style={[styles.actionButton, styles.actionButtonDelete]}
                onPress={handleDelete}
                activeOpacity={0.7}>
                <Ionicons
                  name={
                    collectionName
                      ? 'bookmark-outline'
                      : isRemote
                        ? 'eye-off-outline'
                        : 'trash-outline'
                  }
                  size={20}
                  color="#ff3b30"
                />
                <Text style={styles.actionButtonText}>
                  {collectionName
                    ? 'Keluarkan dari koleksi'
                    : isRemote
                      ? 'Sembunyikan dari Feed'
                      : 'Delete Video'}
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
