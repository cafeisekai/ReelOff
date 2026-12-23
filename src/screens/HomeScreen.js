import { Ionicons } from '@expo/vector-icons';
import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  Modal,
  Linking,
  AppState,
  ToastAndroid,
  Alert,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import CloudSearchModal from '../components/CloudSearchModal';
import CollectionFeedModal from '../components/CollectionFeedModal';
import CollectionsModal from '../components/CollectionsModal';
import DownloadSheet from '../components/DownloadSheet';
import PlaylistModal from '../components/PlaylistModal';
import { Segmented, SettingRow } from '../components/SettingRow';
import TopBar from '../components/TopBar';
import VideoFeed from '../components/VideoFeed';
import { useCloudFeed } from '../hooks/useCloudFeed';
import { usePrefs } from '../hooks/usePrefs';
import { BackupError } from '../utils/backup';
import { exportToFolder, exportViaShare, importFromPicker } from '../utils/backupIO';
import { initDownloads, useDownloads } from '../utils/downloadManager';
import {
  DEFAULT_ROOT,
  folderAccess,
  loadRoot,
  notificationsAllowed,
  openAllFilesSettings,
  pickRoot,
  requestNotifications,
  saveRoot,
} from '../utils/downloadSettings';
import { useFullscreenAction } from '../utils/fullscreenBridge';
import { useOriginalAction } from '../utils/originalBridge';
import { C } from '../utils/theme';

const ACCENT = '#5865f2';

export default function HomeScreen({ onRestored }) {
  const { defaultFit, playbackSpeed, changeDefaultFit, changePlaybackSpeed } = usePrefs();
  const cloud = useCloudFeed(true);

  // ---- Collections ("Koleksi") -------------------------------------------------
  const [collectionsVisible, setCollectionsVisible] = useState(false);
  const [playing, setPlaying] = useState(null); // { id, startKey } while a collection plays
  // What the playlist screen shows: { asset } (the part tapped; its parts are looked up) or
  // { items, title } (a ready-made list, e.g. a search result).
  const [viewer, setViewer] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);

  // Rekaman koleksi hanya menyimpan id; itemnya disusun ulang dari daftar.
  const cloudItem = cloud.itemById;
  const resolveRecord = useCallback(async (rec) => cloudItem(rec.key), [cloudItem]);

  // Gagal menyinkronkan tidak mengeluarkan pengguna dari feed.
  useEffect(() => {
    if (cloud.error && cloud.items.length > 0) ToastAndroid.show(cloud.error, ToastAndroid.LONG);
  }, [cloud.error, cloud.items.length]);

  const [isSettingsVisible, setIsSettingsVisible] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  // Downloads: the queue lives in utils/downloadManager; this is what the settings show.
  const downloads = useDownloads();
  const [downloadsOpen, setDownloadsOpen] = useState(false);
  const [dlRoot, setDlRoot] = useState(DEFAULT_ROOT);
  const [dlAccess, setDlAccess] = useState(null); // null while checking
  const [dlNotify, setDlNotify] = useState(null);
  const refreshDownloadSettings = useCallback(async () => {
    const root = await loadRoot();
    setDlRoot(root);
    setDlAccess(await folderAccess());
    setDlNotify(await notificationsAllowed());
  }, []);
  useEffect(() => {
    initDownloads();
  }, []);
  // The settings are read when the screen opens and again when the app comes back from the
  // system screen where access was granted.
  useEffect(() => {
    if (isSettingsVisible || downloadsOpen) refreshDownloadSettings();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active' && (isSettingsVisible || downloadsOpen)) refreshDownloadSettings();
    });
    return () => sub.remove();
  }, [isSettingsVisible, downloadsOpen, refreshDownloadSettings]);
  const [isFocusMode, setIsFocusMode] = useState(false);
  // Set while the active video is landscape: the top bar then shows the Fullscreen icon.
  const fullscreenAction = useFullscreenAction();
  // "HD" for the picture on screen: where a landscape video has its Fullscreen button.
  const originalAction = useOriginalAction();

  // ---- Backup / restore (encrypted .reeloff file; see utils/backup.js) ----------
  const runBackup = async (task, doneText) => {
    setBackupBusy(true);
    try {
      const name = await task();
      Alert.alert('Cadangan siap', `${doneText}\n${name}`);
    } catch (e) {
      // Closing the system picker rejects with a "cancel" error: not worth a message.
      if (!/cancel/i.test(e?.message || '')) {
        Alert.alert('Gagal mencadangkan', e?.message || String(e));
      }
    } finally {
      setBackupBusy(false);
    }
  };

  const handleExportBackup = () =>
    Alert.alert(
      'Ekspor cadangan',
      'Berisi koleksi dan pengaturan tampilan. File-nya terenkripsi dan hanya bisa dibuka ReelOFF. Simpan di tempat yang privat.',
      [
        {
          text: 'Simpan ke folder',
          onPress: () => runBackup(exportToFolder, 'Tersimpan di folder yang kamu pilih.'),
        },
        {
          text: 'Bagikan / Google Drive',
          onPress: () => runBackup(exportViaShare, 'Pilih Drive di daftar yang muncul.'),
        },
        { text: 'Batal', style: 'cancel' },
      ]
    );

  const handleImportBackup = () =>
    Alert.alert(
      'Impor cadangan',
      'Pengaturan dan koleksi di aplikasi ini akan diganti dengan isi cadangan. Lanjutkan?',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Pilih file',
          onPress: async () => {
            setBackupBusy(true);
            try {
              const count = await importFromPicker();
              setIsSettingsVisible(false);
              Alert.alert('Berhasil dipulihkan', `${count} pengaturan dipulihkan.`);
              onRestored?.();
            } catch (e) {
              if (e instanceof BackupError) Alert.alert('Cadangan tidak bisa dibuka', e.message);
              else if (!/cancel/i.test(e?.message || '')) {
                Alert.alert('Gagal memulihkan', e?.message || String(e));
              }
            } finally {
              setBackupBusy(false);
            }
          },
        },
      ]
    );

  if (cloud.items.length === 0) {
    return (
      <View style={styles.centered}>
        {cloud.loading ? (
          <>
            <ActivityIndicator size="large" color={ACCENT} />
            <Text style={styles.loadingText}>MEMUAT DAFTAR...</Text>
          </>
        ) : (
          <>
            <View style={styles.emptyStateIcon}>
              <Ionicons name="cloud-outline" size={64} color="rgba(88,101,242,0.8)" />
            </View>
            <Text style={styles.text}>
              {cloud.error ? 'Gagal Memuat Daftar' : 'Belum Ada Media'}
            </Text>
            <Text style={styles.subtext}>{cloud.error || 'Belum ada media.'}</Text>
            <TouchableOpacity style={styles.buttonMain} onPress={cloud.refresh}>
              <Ionicons name="refresh" size={20} color="#000" style={{ marginRight: 8 }} />
              <Text style={styles.buttonMainText}>Muat Ulang</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    );
  }

  // Active Feed Layering
  return (
    <View style={styles.container}>
      <VideoFeed
        key={`cloud-${cloud.feedVersion}`}
        videos={cloud.items}
        defaultFit={defaultFit}
        initialVideoId={null}
        playbackSpeed={playbackSpeed}
        onVideoDeleted={cloud.hideItem}
        onFocusModeChange={setIsFocusMode}
        playlist={{
          autoNext: false,
          fetchParts: cloud.fetchParts,
          onOpen: (asset) => setViewer({ asset }),
          partCount: cloud.partCount,
        }}
        suspended={collectionsVisible || !!playing || !!viewer}
      />

      {!isFocusMode && (
        <TopBar
          feedLabel="Feed"
          onOpenCollections={() => setCollectionsVisible(true)}
          onOpenSettings={() => setIsSettingsVisible(true)}
          leftIcon="refresh"
          leftLoading={cloud.loading}
          onLeftPress={cloud.refresh}
          onFullscreen={fullscreenAction ? fullscreenAction.enter : undefined}
          onSearch={() => setSearchOpen(true)}
          original={originalAction}
          downloads={downloads}
          onDownloadsPress={() => setDownloadsOpen(true)}
        />
      )}

      {/* Collections: list + player (the player is declared last so it opens on top) */}
      <CollectionsModal
        visible={collectionsVisible}
        onClose={() => setCollectionsVisible(false)}
        onPlay={(id, startKey) => setPlaying({ id, startKey })}
      />
      <CloudSearchModal
        visible={searchOpen}
        onClose={() => setSearchOpen(false)}
        db={cloud.db}
        series={cloud.series}
        hidden={cloud.hidden}
        onPlay={(list) => {
          setSearchOpen(false);
          setViewer(list);
        }}
      />
      <DownloadSheet
        visible={downloadsOpen}
        onClose={() => setDownloadsOpen(false)}
        destination={
          dlAccess
            ? dlRoot
            : 'Galeri (aktifkan Akses semua file di Pengaturan untuk memakai folder sendiri)'
        }
      />
      <PlaylistModal
        visible={!!viewer}
        asset={viewer?.asset}
        items={viewer?.items}
        title={viewer?.title}
        startId={viewer?.startId}
        fetchParts={cloud.fetchParts}
        autoNext
        onClose={() => setViewer(null)}
        defaultFit={defaultFit}
        playbackSpeed={playbackSpeed}
      />
      <CollectionFeedModal
        visible={!!playing}
        collectionId={playing?.id}
        startKey={playing?.startKey}
        onClose={() => setPlaying(null)}
        resolve={resolveRecord}
        defaultFit={defaultFit}
        playbackSpeed={playbackSpeed}
      />

      {/* Settings — Full Screen */}
      <Modal visible={isSettingsVisible} transparent={false} animationType="slide">
        <View style={styles.settingsScreen}>
          <SafeAreaView style={{ flex: 1 }} edges={['top', 'left', 'right', 'bottom']}>
            <View style={styles.settingsHeader}>
              <Text style={styles.modalTitle}>Pengaturan</Text>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setIsSettingsVisible(false)}>
                <Ionicons name="close" size={24} color={C.muted} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={styles.settingsBody}
              showsVerticalScrollIndicator={false}>
              <Text style={styles.sectionLabel}>TAMPILAN</Text>
              <View style={styles.group}>
                <SettingRow icon="scan-outline" title="Rasio">
                  <Segmented
                    value={defaultFit}
                    onChange={changeDefaultFit}
                    options={[
                      ['contain', 'Asli'],
                      ['cover', 'Penuh'],
                    ]}
                  />
                </SettingRow>
                <SettingRow icon="speedometer-outline" title="Tahan untuk cepat" last>
                  <Segmented
                    value={playbackSpeed}
                    onChange={changePlaybackSpeed}
                    options={[
                      [1.5, '1.5x'],
                      [2.0, '2x'],
                    ]}
                  />
                </SettingRow>
              </View>

              <Text style={styles.sectionLabel}>UNDUHAN</Text>
              <View style={styles.group}>
                <SettingRow
                  icon={dlAccess ? 'shield-checkmark' : 'shield-outline'}
                  active={dlAccess}
                  title="Akses semua file"
                  sub={dlAccess ? 'Aktif' : 'Belum aktif, unduhan masuk ke galeri'}
                  onPress={openAllFilesSettings}
                />
                <SettingRow
                  icon={dlAccess ? 'folder-open' : 'folder-open-outline'}
                  active={dlAccess}
                  title="Folder unduhan"
                  sub={dlRoot.replace('/storage/emulated/0/', '')}
                  onPress={async () => {
                    try {
                      await pickRoot();
                      refreshDownloadSettings();
                    } catch (e) {
                      if (!/cancel/i.test(e?.message || '')) Alert.alert('Folder', e?.message);
                    }
                  }}
                  onLongPress={async () => {
                    await saveRoot(null);
                    refreshDownloadSettings();
                    ToastAndroid.show('Folder kembali ke bawaan', ToastAndroid.SHORT);
                  }}
                />
                <SettingRow
                  icon={dlNotify ? 'notifications' : 'notifications-off-outline'}
                  active={dlNotify}
                  title="Notifikasi progres"
                  sub={dlNotify ? 'Aktif' : 'Ketuk untuk mengizinkan'}
                  onPress={async () => {
                    const ok = await requestNotifications();
                    if (!ok) Linking.openSettings();
                    refreshDownloadSettings();
                  }}
                />
                <SettingRow
                  icon={downloads?.active ? 'download' : 'download-outline'}
                  active={downloads?.active}
                  title="Daftar unduhan"
                  onPress={() => {
                    setIsSettingsVisible(false);
                    setDownloadsOpen(true);
                  }}
                  last
                />
              </View>

              <Text style={styles.sectionLabel}>CADANGAN</Text>
              <View style={styles.group}>
                <SettingRow
                  icon="cloud-upload-outline"
                  title="Ekspor cadangan"
                  disabled={backupBusy}
                  onPress={handleExportBackup}
                />
                <SettingRow
                  icon="cloud-download-outline"
                  title="Impor cadangan"
                  disabled={backupBusy}
                  onPress={handleImportBackup}
                  last
                />
              </View>
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  loadingText: {
    color: '#fff',
    fontSize: 13,
    letterSpacing: 3,
    opacity: 0.7,
    fontWeight: '600',
    marginTop: 24,
  },
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000',
  },
  text: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 8,
  },
  subtext: {
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'center',
    fontSize: 15,
    marginBottom: 30,
    paddingHorizontal: 20,
    lineHeight: 22,
  },
  buttonMain: {
    backgroundColor: '#fff',
    paddingVertical: 16,
    paddingHorizontal: 30,
    borderRadius: 16,
    width: '85%',
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  buttonMainText: {
    color: '#000',
    fontWeight: '800',
    fontSize: 16,
    letterSpacing: -0.2,
  },
  emptyStateIcon: {
    marginBottom: 20,
    opacity: 0.5,
  },
  settingsScreen: { flex: 1, backgroundColor: C.bg },
  settingsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  modalTitle: { color: C.text, fontSize: 20, fontWeight: '800' },
  closeButton: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  settingsBody: { paddingHorizontal: 12, paddingBottom: 24 },
  sectionLabel: {
    color: C.muted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginTop: 14,
    marginBottom: 6,
    marginLeft: 4,
  },
  group: { backgroundColor: C.card, borderRadius: 10, overflow: 'hidden' },
});
