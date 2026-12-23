import { Ionicons } from '@expo/vector-icons';
import * as MediaLibrary from 'expo-media-library';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  Modal,
  FlatList,
  Image,
  Linking,
  AppState,
  ToastAndroid,
  Alert,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import AlbumChips from '../components/AlbumChips';
import CloudSearchModal from '../components/CloudSearchModal';
import CollectionFeedModal from '../components/CollectionFeedModal';
import CollectionsModal from '../components/CollectionsModal';
import DiscordSettings from '../components/DiscordSettings';
import DownloadSheet from '../components/DownloadSheet';
import PikpakSettings from '../components/PikpakSettings';
import PlaylistModal from '../components/PlaylistModal';
import SearchModal from '../components/SearchModal';
import SyncSheet from '../components/SyncSheet';
import TopBar from '../components/TopBar';
import VideoFeed from '../components/VideoFeed';
import { useCatalog } from '../hooks/useCatalog';
import { useCloudFeed } from '../hooks/useCloudFeed';
import { useDiscordFeed } from '../hooks/useDiscordFeed';
import { usePikpakFeed } from '../hooks/usePikpakFeed';
import { useVideos } from '../hooks/useVideos';
import { BackupError } from '../utils/backup';
import { exportToFolder, exportViaShare, importFromPicker } from '../utils/backupIO';
import { seriesInfo } from '../utils/catalogIndex';
import { playItemsOf, stubsToResolve } from '../utils/catalogSearch';
import { catalogStore } from '../utils/catalogStore';
import { galleryItemFromRecord } from '../utils/collections';
import { resolveEntries, resolveSavedDiscord, sourceOfRecord } from '../utils/discord';
import { initDownloads, setUrlRefresher, useDownloads } from '../utils/downloadManager';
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
import { ensureMediaPermission, getNativePermission } from '../utils/mediaPermissions';
import { useOriginalAction } from '../utils/originalBridge';
import { groupImageRuns } from '../utils/playlist';

export default function HomeScreen({ onRestored }) {
  const {
    videos,
    loading,
    error,
    appMode,
    defaultFit,
    initialVideoId,
    playbackSpeed,
    changeDefaultFit,
    changePlaybackSpeed,
    deleteVideo,
    getManualSelectionPool,
    addManualVideos,
    autoScanGallery,
    resetVault,
    enableMode,
  } = useVideos();

  const isDiscord = appMode === 'discord';
  const discord = useDiscordFeed(isDiscord);
  // Local catalog of the Discord sources, filled in the background while the app is open.
  const catalog = useCatalog({
    token: discord.token,
    sources: discord.catalogSources,
    enabled: isDiscord && discord.ready,
  });
  const [syncSheetVisible, setSyncSheetVisible] = useState(false);
  // What the feed has loaded is also noted in the catalog (gaps the sync has not reached).
  const { noteItems } = catalog;
  useEffect(() => {
    if (isDiscord) noteItems(discord.items);
  }, [isDiscord, discord.items, noteItems]);
  const [isDiscordSettingsVisible, setIsDiscordSettingsVisible] = useState(false);

  const isPikpak = appMode === 'pikpak';
  const pikpak = usePikpakFeed(isPikpak);
  const [isPikpakSettingsVisible, setIsPikpakSettingsVisible] = useState(false);
  const isCloud = appMode === 'cloud';
  const cloud = useCloudFeed(isCloud);
  // Jalur cloud adalah bawaan: dipakai bila belum ada mode yang dipilih.
  useEffect(() => {
    if (!loading && appMode === null) enableMode('cloud');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, appMode]);
  // Whichever remote source currently feeds the player.
  const isRemote = isDiscord || isPikpak || isCloud;
  const remote = isCloud ? cloud : isPikpak ? pikpak : discord;
  const cloudMeta = {
    color: '#e0457b',
    soft: 'rgba(224,69,123,0.6)',
    icon: 'cloud-outline',
    loading: 'MEMUAT DAFTAR...',
    errorTitle: 'Gagal Memuat Daftar',
    emptyText: 'Belum ada media.',
    settings: 'Coba Lagi',
    openSettings: () => cloud.refresh(),
  };
  const remoteMeta = isCloud
    ? cloudMeta
    : isPikpak
      ? {
          color: '#ff8a3d',
          soft: 'rgba(255,138,61,0.6)',
          icon: 'cloud',
          loading: 'MEMUAT VIDEO PIKPAK...',
          setupTitle: 'Sambungkan PikPak',
          setupText: 'Masuk dengan akunmu lalu pilih folder yang mau diputar.',
          errorTitle: 'Gagal Memuat PikPak',
          emptyText: 'Tidak ada video di folder ini (atau semuanya sudah disembunyikan).',
          settings: 'Pengaturan PikPak',
          openSettings: () => setIsPikpakSettingsVisible(true),
        }
      : {
          color: '#5865F2',
          soft: 'rgba(88,101,242,0.6)',
          icon: 'logo-discord',
          loading: 'MEMUAT CHANNEL DISCORD...',
          setupTitle: 'Sambungkan Discord',
          setupText: 'Isi token bot dan channel yang mau diputar.',
          errorTitle: 'Gagal Memuat Channel',
          emptyText:
            'Tidak ada video atau gambar di channel ini (atau semuanya sudah disembunyikan).',
          settings: 'Pengaturan Discord',
          openSettings: () => setIsDiscordSettingsVisible(true),
        };

  // ---- Collections ("Koleksi") -------------------------------------------------
  const [collectionsVisible, setCollectionsVisible] = useState(false);
  const [playing, setPlaying] = useState(null); // { id, startKey } while a collection plays
  // What the playlist screen shows: { asset } (the part tapped; its parts are looked up) or
  // { items, title } (a ready-made list, e.g. a search result).
  const [viewer, setViewer] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchChannel, setSearchChannel] = useState(null);
  const [searchBusy, setSearchBusy] = useState(false);
  const currentItem = useRef(null); // the item showing in the main feed
  const handleActiveItem = useCallback((item) => {
    currentItem.current = item;
  }, []);
  const discordToken = discord.token;
  const resolvePikpakFile = pikpak.resolveFile;
  const cloudItem = cloud.itemById;

  // Saved records hold no playable link (Discord/PikPak links expire), so each one is
  // looked up again from where it came from.
  // ---- Search (over the local catalog) --------------------------------------
  const openSearch = () => {
    // Starts in the channel that is playing (a thread counts as its channel).
    setSearchChannel(currentItem.current?.parentId || discord.config.activeChannelId || null);
    setSearchOpen(true);
  };

  const openSearchThread = (thread) => {
    setSearchOpen(false);
    discord.selectThread(thread.parentId, thread.id);
  };

  // Turns stubs (search results with no link yet) into real items: the messages around them
  // are read once and everything wanted is picked from there. Returns a Map of stub id ->
  // item; a stub that cannot be found is simply missing from it.
  const resolveStubs = useCallback(
    async (stubs) => {
      const found = new Map();
      const bySource = new Map();
      for (const stub of stubs) {
        if (!bySource.has(stub.src)) bySource.set(stub.src, []);
        bySource.get(stub.src).push(stub);
      }
      for (const [srcId, list] of bySource) {
        const source = discord.catalogSources.find((s) => s.id === srcId);
        if (!source) continue;
        const items = await resolveEntries(
          discord.token,
          source,
          list.flatMap((s) => s.entries)
        );
        const byId = new Map(items.map((it) => [it.id, it]));
        for (const stub of list) {
          if (stub.album) {
            const pictures = stub.entries.map((e) => byId.get(e.i)).filter(Boolean);
            const grouped = groupImageRuns(pictures);
            const album = grouped.find((g) => g.images) || grouped[0];
            if (album) found.set(stub.id, album);
          } else {
            const item = byId.get(stub.entries[0].i);
            if (item) found.set(stub.id, item);
          }
        }
      }
      return found;
    },
    [discord.token, discord.catalogSources]
  );

  // Plays the search results as one feed, in the order they are listed, starting at the one
  // tapped: scrolling up and down moves through the list. Only what is near the start is
  // looked up now; the rest follows as it comes close.
  const playSearchResults = async (groups, startGroupId, query) => {
    const stubs = playItemsOf(groups);
    const at = Math.max(
      0,
      stubs.findIndex((s) => s.groupId === startGroupId)
    );
    setSearchBusy(true);
    try {
      const first = await resolveStubs(
        stubsToResolve(stubs, at, new Set(), { before: 1, after: 4 })
      );
      const start = first.get(stubs[at].id);
      if (!start) throw new Error('Pesan atau filenya sudah dihapus.');
      setSearchOpen(false);
      setViewer({
        items: stubs.map((s) => first.get(s.id) || s),
        startId: start.id,
        title: `Hasil “${query}” · ${stubs.length}`,
        resolve: resolveStubs,
      });
    } catch (e) {
      Alert.alert('Tidak bisa dibuka', e?.message || 'Coba lagi sebentar lagi.');
    } finally {
      setSearchBusy(false);
    }
  };

  const resolveRecord = useCallback(
    async (rec) => {
      if (rec.source === 'discord') {
        // A saved album: bring all its pictures back, not just the first.
        if (rec.album?.length > 1) {
          try {
            const items = groupImageRuns(
              await resolveEntries(discordToken, sourceOfRecord(rec), rec.album)
            );
            const album = items.find((it) => it.images) || items[0];
            if (album) return album;
          } catch (_) {
            /* fall back to the first picture below */
          }
        }
        return resolveSavedDiscord(discordToken, rec);
      }
      if (rec.source === 'pikpak') return resolvePikpakFile(rec);
      if (rec.source === 'cloud') return cloudItem(rec.key);
      return rec.uri ? galleryItemFromRecord(rec) : null;
    },
    [discordToken, resolvePikpakFile, cloudItem]
  );

  // Surface "load more" failures without kicking the user out of the feed.
  useEffect(() => {
    if (isRemote && remote.error && remote.items.length > 0) {
      ToastAndroid.show(remote.error, ToastAndroid.LONG);
    }
  }, [isRemote, remote.error, remote.items.length]);

  const openPikpakSettings = () => {
    setIsSettingsVisible(false);
    setIsPikpakSettingsVisible(true);
  };

  const handleSavedPikpak = async () => {
    if (!isPikpak) await enableMode('pikpak');
    else pikpak.refresh();
    setIsPikpakSettingsVisible(false);
  };

  function renderPikpakSettings() {
    return (
      <PikpakSettings
        visible={isPikpakSettingsVisible}
        onClose={() => setIsPikpakSettingsVisible(false)}
        feed={pikpak}
        onSaved={handleSavedPikpak}
      />
    );
  }

  const openDiscordSettings = () => {
    setIsSettingsVisible(false);
    setIsDiscordSettingsVisible(true);
  };

  const handleSaveDiscord = async (settings) => {
    await discord.saveSettings(settings);
    if (!isDiscord) await enableMode('discord');
    else discord.refresh();
    setIsDiscordSettingsVisible(false);
  };

  function renderDiscordSettings() {
    return (
      <DiscordSettings
        visible={isDiscordSettingsVisible}
        onClose={() => setIsDiscordSettingsVisible(false)}
        initialToken={discord.token}
        initialChannels={discord.config.channels}
        initialShuffle={discord.config.shuffle}
        initialIncludeThreads={discord.config.includeThreads}
        initialAutoNextPart={discord.config.autoNextPart}
        initialHideExtraParts={discord.config.hideExtraParts}
        hiddenCount={discord.hiddenCount}
        onSave={handleSaveDiscord}
        onClearHidden={() => {
          setIsDiscordSettingsVisible(false);
          discord.clearHidden();
        }}
      />
    );
  }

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
    setDlAccess(await folderAccess(root));
    setDlNotify(await notificationsAllowed());
  }, []);
  useEffect(() => {
    initDownloads();
  }, []);
  // A download whose link has expired (Discord links last a day) gets a fresh one from the
  // message it came from.
  useEffect(() => {
    setUrlRefresher(async (file) => {
      if (!file.ref || !discord.token) return null;
      const item = await resolveSavedDiscord(discord.token, { ...file.ref, key: file.id });
      return item?.uri || null;
    });
  }, [discord.token]);
  // The settings are read when the screen opens and again when the app comes back from the
  // system screen where access was granted.
  useEffect(() => {
    if (isSettingsVisible || downloadsOpen) refreshDownloadSettings();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active' && (isSettingsVisible || downloadsOpen)) refreshDownloadSettings();
    });
    return () => sub.remove();
  }, [isSettingsVisible, downloadsOpen, refreshDownloadSettings]);
  const [isPickerVisible, setIsPickerVisible] = useState(false);
  const [isFetchingPool, setIsFetchingPool] = useState(false);
  const [galleryPool, setGalleryPool] = useState([]);
  const [selectedVideos, setSelectedVideos] = useState(new Set());
  const [syncStatus, setSyncStatus] = useState('Synchronizing Vault...');
  const [galleryPermissionStatus, setGalleryPermissionStatus] = useState('undetermined');
  const [isFocusMode, setIsFocusMode] = useState(false);
  // Set while the active video is landscape: the top bar then shows the Fullscreen icon.
  const fullscreenAction = useFullscreenAction();
  // "HD" for the picture on screen: where a landscape video has its Fullscreen button.
  const originalAction = useOriginalAction();

  // Album filtering state hoisted to Home
  const [selectedAlbumId, setSelectedAlbumId] = useState(null);
  const [filteredVideos, setFilteredVideos] = useState(videos);

  useEffect(() => {
    if (!selectedAlbumId) {
      setFilteredVideos(videos);
    } else {
      const vaultIds = new Set(videos.map((v) => v.id));
      setFilteredVideos((prev) => prev.filter((v) => vaultIds.has(v.id)));
    }
  }, [videos, selectedAlbumId]);

  const handleAlbumSelect = async (albumId) => {
    if (!albumId) {
      setSelectedAlbumId(null);
      setFilteredVideos(videos);
      return;
    }
    setSelectedAlbumId(albumId);
    try {
      // Need to import MediaLibrary at top
      const MediaLibrary = require('expo-media-library');
      const res = await MediaLibrary.getAssetsAsync({
        album: albumId,
        mediaType: MediaLibrary.MediaType.video,
        first: 1000,
      });
      const mapped = res.assets.map((a) => ({
        id: a.id,
        uri: a.uri,
        filename: a.filename,
      }));
      const vaultIds = new Set(videos.map((v) => v.id));
      const filtered = mapped.filter((v) => vaultIds.has(v.id));
      setFilteredVideos(filtered);
    } catch (e) {
      console.error('Failed to load assets for album filter:', e);
    }
  };

  useEffect(() => {
    const checkAndPromptPermission = async () => {
      // Remote feeds need no gallery access.
      if (appMode === null || appMode === 'discord' || appMode === 'cloud') return;
      if (videos.length === 0) {
        const current = await getNativePermission();
        if (current === 'granted') {
          setGalleryPermissionStatus('granted');
        } else {
          // Actively prompt instantly so user doesn't get stuck
          const requested = await ensureMediaPermission({ forceRequest: true });
          setGalleryPermissionStatus(requested);
        }
      }
    };
    checkAndPromptPermission();
  }, [appMode, videos.length]);

  // Pagination states for native gallery selection
  const [hasNextPage, setHasNextPage] = useState(false);
  const [endCursor, setEndCursor] = useState(undefined);
  const [isFetchingNextPage, setIsFetchingNextPage] = useState(false);

  // Status rotation for better UX perceived speed
  useEffect(() => {
    if (loading && !isPickerVisible) {
      const statuses = [
        'Connecting Media Bridge...',
        'Mapping Chronological Vault...',
        'Calibrating Hardware Decoders...',
        'Securing Private Assets...',
        'Applying Zero-Copy Logic...',
      ];
      let i = 0;
      const interval = setInterval(() => {
        setSyncStatus(statuses[i % statuses.length]);
        i++;
      }, 1500);
      return () => clearInterval(interval);
    }
  }, [loading, isPickerVisible]);

  // Wrapped sync actions that seamlessly drop the Modal overlay prior to executing
  const handleAutoScan = async () => {
    setIsSettingsVisible(false);
    await autoScanGallery();
  };

  const handleManualPath = async () => {
    setIsSettingsVisible(false);
    setIsPickerVisible(true);
    setIsFetchingPool(true);

    const result = await getManualSelectionPool(120, undefined); // Fetch a slightly larger initial screen batch (4 rows of 3 grid items = 12, so 120 is great)
    setGalleryPool(result.assets);
    setHasNextPage(result.hasNextPage);
    setEndCursor(result.endCursor);

    setSelectedVideos(new Set());
    setIsFetchingPool(false);
  };

  const loadNextPage = async () => {
    if (!hasNextPage || isFetchingNextPage) return;

    setIsFetchingNextPage(true);
    const result = await getManualSelectionPool(120, endCursor);
    setGalleryPool((prev) => [...prev, ...result.assets]);
    setHasNextPage(result.hasNextPage);
    setEndCursor(result.endCursor);
    setIsFetchingNextPage(false);
  };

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
      'Berisi sumber Discord/PikPak (termasuk token), koleksi, dan pengaturan tampilan. File-nya terenkripsi dan hanya bisa dibuka ReelOFF. Simpan di tempat yang privat.',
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
      'Pengaturan, token, dan koleksi di aplikasi ini akan diganti dengan isi cadangan. Lanjutkan?',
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

  const handleReset = async () => {
    setIsSettingsVisible(false);
    await resetVault();
  };

  const toggleVideoSelection = (id) => {
    setSelectedVideos((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const finalizeManualSelection = async () => {
    const chosen = galleryPool.filter((v) => selectedVideos.has(v.id));
    if (chosen.length > 0) {
      await addManualVideos(chosen);
    }
    setIsPickerVisible(false);
  };

  if (loading && !isPickerVisible) {
    return (
      <View style={[styles.centered, { backgroundColor: '#000' }]}>
        <ActivityIndicator size="large" color="#fff" />
        <Text
          style={[
            styles.text,
            { fontSize: 13, letterSpacing: 3, opacity: 0.7, fontWeight: '600', marginTop: 24 },
          ]}>
          {syncStatus.toUpperCase()}
        </Text>
      </View>
    );
  }

  if (isRemote && remote.items.length === 0) {
    if (remote.loading) {
      return (
        <View style={[styles.centered, { backgroundColor: '#000' }]}>
          <ActivityIndicator size="large" color={remoteMeta.color} />
          <Text
            style={[
              styles.text,
              { fontSize: 13, letterSpacing: 3, opacity: 0.7, fontWeight: '600', marginTop: 24 },
            ]}>
            {remoteMeta.loading}
          </Text>
          {renderDiscordSettings()}
          {renderPikpakSettings()}
        </View>
      );
    }
    return (
      <View style={styles.centered}>
        <View style={styles.emptyStateIcon}>
          <Ionicons name={remoteMeta.icon} size={64} color={remoteMeta.soft} />
        </View>
        <Text style={styles.text}>
          {!remote.isConfigured
            ? remoteMeta.setupTitle
            : remote.error
              ? remoteMeta.errorTitle
              : 'Belum Ada Media'}
        </Text>
        <Text style={styles.subtext}>
          {!remote.isConfigured
            ? remoteMeta.setupText
            : remote.error || remote.notice || remoteMeta.emptyText}
        </Text>
        {!!remote.error && !!remote.notice && (
          <Text style={[styles.subtext, { marginTop: -16 }]}>{remote.notice}</Text>
        )}
        <TouchableOpacity
          style={[styles.buttonMain, { backgroundColor: remoteMeta.color }]}
          onPress={remoteMeta.openSettings}>
          <Ionicons name="settings-outline" size={20} color="#fff" style={{ marginRight: 8 }} />
          <Text style={[styles.buttonMainText, { color: '#fff' }]}>{remoteMeta.settings}</Text>
        </TouchableOpacity>
        {remote.isConfigured && (
          <TouchableOpacity style={styles.buttonOutline} onPress={remote.refresh}>
            <Ionicons name="refresh" size={20} color="#fff" style={{ marginRight: 8 }} />
            <Text style={styles.buttonOutlineText}>Muat Ulang</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.buttonOutline} onPress={resetVault}>
          <Ionicons name="images-outline" size={20} color="#fff" style={{ marginRight: 8 }} />
          <Text style={styles.buttonOutlineText}>Kembali ke Galeri HP</Text>
        </TouchableOpacity>
        {renderDiscordSettings()}
        {renderPikpakSettings()}
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={styles.text}>System Notice</Text>
        <Text style={styles.subtext}>{error}</Text>
        <TouchableOpacity style={[styles.buttonMain, { marginTop: 10 }]} onPress={handleManualPath}>
          <Text style={styles.buttonMainText}>Select Manually</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Raw routing page safely awaiting routing protocol instructions natively
  if (!isRemote && (appMode === null || videos.length === 0)) {
    return (
      <View style={styles.centered}>
        <View style={styles.emptyStateIcon}>
          <Ionicons name="lock-open-outline" size={64} color="rgba(255,255,255,0.2)" />
        </View>

        <Text style={styles.text}>Your Vault is Empty</Text>
        <Text style={styles.subtext}>
          Choose how you want to natively sync your local gallery to ReelOFF.
        </Text>

        {/* Visual step-by-step guide */}
        <View style={styles.stepsContainer}>
          <TouchableOpacity
            style={[styles.step, galleryPermissionStatus === 'granted' && { opacity: 0.5 }]}
            onPress={async () => {
              const perm = await ensureMediaPermission({ forceRequest: true });
              setGalleryPermissionStatus(perm);

              if (perm !== 'granted') {
                const native = await MediaLibrary.getPermissionsAsync();
                // Only show the Settings alert if the OS blocks the native popup (canAskAgain is false)
                if (!native.canAskAgain) {
                  Alert.alert(
                    'Permission Required',
                    'The OS has blocked permission requests. Please allow gallery access in Settings to continue.',
                    [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Settings', onPress: () => Linking.openSettings() },
                    ]
                  );
                }
              }
            }}>
            <View
              style={[
                styles.stepNumber,
                galleryPermissionStatus === 'granted' && { backgroundColor: '#4cd964' },
              ]}>
              {galleryPermissionStatus === 'granted' ? (
                <Ionicons name="checkmark" size={16} color="#000" />
              ) : (
                <Text style={styles.stepNumberText}>1</Text>
              )}
            </View>
            <Text
              style={[
                styles.stepLabel,
                galleryPermissionStatus === 'granted' && { color: '#4cd964' },
              ]}>
              Grant Gallery Access
            </Text>
          </TouchableOpacity>

          <View style={[styles.step, { opacity: galleryPermissionStatus === 'granted' ? 1 : 0.4 }]}>
            <View style={styles.stepNumber}>
              <Text style={styles.stepNumberText}>2</Text>
            </View>
            <Text style={styles.stepLabel}>Choose Sync Method</Text>
          </View>

          <View style={[styles.step, { opacity: 0.4 }]}>
            <View style={styles.stepNumber}>
              <Text style={styles.stepNumberText}>3</Text>
            </View>
            <Text style={styles.stepLabel}>Start Browsing</Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.buttonOutline, { borderColor: 'rgba(88,101,242,0.6)' }]}
          onPress={() => setIsDiscordSettingsVisible(true)}>
          <Ionicons name="logo-discord" size={20} color="#5865F2" style={{ marginRight: 8 }} />
          <Text style={styles.buttonOutlineText}>Putar dari Channel Discord</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.buttonOutline, { borderColor: 'rgba(255,138,61,0.6)' }]}
          onPress={() => setIsPikpakSettingsVisible(true)}>
          <Ionicons name="cloud" size={20} color="#ff8a3d" style={{ marginRight: 8 }} />
          <Text style={styles.buttonOutlineText}>Putar dari PikPak</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.buttonMain, galleryPermissionStatus !== 'granted' && { opacity: 0.5 }]}
          onPress={galleryPermissionStatus === 'granted' ? autoScanGallery : null}>
          <Ionicons name="sync" size={20} color="#000" style={{ marginRight: 8 }} />
          <Text style={styles.buttonMainText}>Live Auto-Sync OS Gallery</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.buttonOutline, galleryPermissionStatus !== 'granted' && { opacity: 0.5 }]}
          onPress={galleryPermissionStatus === 'granted' ? handleManualPath : null}>
          <Ionicons name="folder-open-outline" size={20} color="#fff" style={{ marginRight: 8 }} />
          <Text style={styles.buttonOutlineText}>Custom Select Manually</Text>
        </TouchableOpacity>

        {/* Picker Modal positioned for early access */}
        {renderPickerModal()}
        {renderDiscordSettings()}
        {renderPikpakSettings()}
      </View>
    );
  }

  function renderPickerModal() {
    return (
      <Modal visible={isPickerVisible} animationType="slide">
        <SafeAreaView style={styles.pickerContainer}>
          <View style={styles.pickerHeader}>
            <TouchableOpacity onPress={() => setIsPickerVisible(false)}>
              <Text style={styles.pickerCancel}>Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.pickerTitle}>Select Videos</Text>
            <TouchableOpacity onPress={finalizeManualSelection}>
              <Text style={styles.pickerDone}>Add ({selectedVideos.size})</Text>
            </TouchableOpacity>
          </View>

          {isFetchingPool ? (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
              <ActivityIndicator size="large" color="#fff" />
              <Text style={{ color: '#888', marginTop: 15, fontSize: 13, letterSpacing: 1 }}>
                SCANNING LOCAL MEDIA
              </Text>
            </View>
          ) : (
            <FlatList
              data={galleryPool}
              keyExtractor={(item) => item.id}
              numColumns={3}
              onEndReached={loadNextPage}
              onEndReachedThreshold={0.5}
              ListFooterComponent={() =>
                isFetchingNextPage ? (
                  <View style={{ paddingVertical: 20 }}>
                    <ActivityIndicator size="small" color="#fff" />
                  </View>
                ) : null
              }
              renderItem={({ item }) => {
                const isAlreadyInVault = videos.some((v) => v.id === item.id);
                const isSelected = selectedVideos.has(item.id);

                return (
                  <TouchableOpacity
                    style={[styles.pickerItem, isAlreadyInVault && { opacity: 0.3 }]}
                    onPress={() => {
                      if (isAlreadyInVault) {
                        ToastAndroid.show(
                          'This video is already in your Vault',
                          ToastAndroid.SHORT
                        );
                      } else {
                        toggleVideoSelection(item.id);
                      }
                    }}>
                    <Image source={{ uri: item.uri }} style={styles.pickerImage} />

                    {isAlreadyInVault ? (
                      <View style={styles.selectionOverlay}>
                        <Ionicons name="lock-closed" size={24} color="rgba(255,255,255,0.7)" />
                      </View>
                    ) : isSelected ? (
                      <View style={styles.selectionOverlay}>
                        <Ionicons name="checkmark-circle" size={24} color="#fff" />
                      </View>
                    ) : null}
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </SafeAreaView>
      </Modal>
    );
  }

  // Active Feed Layering
  return (
    <View style={styles.container}>
      {/* Passing global settings layout efficiently beneath to structure raw render configs */}
      <VideoFeed
        key={isRemote ? `${appMode}-${remote.feedVersion}` : 'local'}
        videos={isRemote ? remote.items : filteredVideos}
        defaultFit={defaultFit}
        initialVideoId={
          isRemote && (remote.config.shuffle || remote.feedVersion > 1) ? null : initialVideoId
        }
        playbackSpeed={playbackSpeed}
        onVideoDeleted={isRemote ? remote.hideItem : deleteVideo}
        onFocusModeChange={setIsFocusMode}
        onActiveItemChange={handleActiveItem}
        onEndReached={isRemote ? remote.loadMore : undefined}
        onMediaError={isRemote ? remote.onMediaError : undefined}
        playlist={
          isCloud
            ? {
                autoNext: false,
                fetchParts: cloud.fetchParts,
                onOpen: (asset) => setViewer({ asset }),
                partCount: cloud.partCount,
              }
            : isDiscord
              ? {
                  // In the main feed a part plays like any video; the Part chip opens the playlist.
                  autoNext: false,
                  fetchParts: discord.fetchParts,
                  onOpen: (asset) => setViewer({ asset }),
                  completeAlbum: discord.completeAlbum,
                  partCount: (asset) => seriesInfo(asset.channelId, asset.partBase)?.count ?? null,
                }
              : undefined
        }
        suspended={collectionsVisible || !!playing || !!viewer}
        channelPicker={
          isDiscord && discord.config.channels.length > 0
            ? {
                channels: discord.config.channels,
                activeChannelId: discord.config.activeChannelId,
                onSelect: discord.selectChannel,
                threads: discord.threadMap,
                activeThreadId: discord.config.activeThreadId,
                includeThreads: discord.config.includeThreads,
                onSelectThread: discord.selectThread,
              }
            : undefined
        }
      />

      {!isFocusMode && (
        <>
          <TopBar
            feedLabel={
              isDiscord ? 'Discord' : isPikpak ? 'PikPak' : isCloud ? 'ReelOFF' : 'Untuk Anda'
            }
            onOpenCollections={() => setCollectionsVisible(true)}
            onOpenSettings={() => setIsSettingsVisible(true)}
            leftIcon={appMode === 'manual' ? 'add' : isRemote ? 'refresh' : null}
            leftLoading={isRemote && (remote.loading || remote.loadingMore)}
            onLeftPress={appMode === 'manual' ? handleManualPath : remote.refresh}
            onFullscreen={fullscreenAction ? fullscreenAction.enter : undefined}
            sync={catalog}
            onSyncPress={() => setSyncSheetVisible(true)}
            onSearch={isDiscord ? openSearch : isCloud ? () => setSearchOpen(true) : undefined}
            original={originalAction}
            downloads={downloads}
            onDownloadsPress={() => setDownloadsOpen(true)}
          />
          <SyncSheet
            visible={syncSheetVisible}
            sync={catalog}
            onClose={() => setSyncSheetVisible(false)}
          />

          {!isRemote && (
            <View
              style={{
                position: 'absolute',
                top:
                  96 +
                  (fullscreenAction || originalAction?.available ? 44 : 0) +
                  (catalog.visible ? 44 : 0) +
                  (downloads.active ? 44 : 0),
                zIndex: 10,
                width: '100%',
              }}>
              <AlbumChips selectedAlbumId={selectedAlbumId} onSelect={handleAlbumSelect} />
            </View>
          )}
        </>
      )}

      {/* Picker Modal Integration */}
      {renderPickerModal()}
      {renderDiscordSettings()}
      {renderPikpakSettings()}

      {/* Collections: list + player (the player is declared last so it opens on top) */}
      <CollectionsModal
        visible={collectionsVisible}
        onClose={() => setCollectionsVisible(false)}
        onPlay={(id, startKey) => setPlaying({ id, startKey })}
      />
      <CloudSearchModal
        visible={isCloud && searchOpen}
        onClose={() => setSearchOpen(false)}
        db={cloud.db}
        series={cloud.series}
        hidden={cloud.hidden}
        onPlay={(list) => {
          setSearchOpen(false);
          setViewer(list);
        }}
      />
      <SearchModal
        visible={!isCloud && searchOpen}
        onClose={() => setSearchOpen(false)}
        sources={discord.catalogSources}
        channelId={searchChannel}
        loadEntries={catalogStore.loadEntries}
        token={discord.token}
        busy={searchBusy}
        onOpenThread={openSearchThread}
        onPlayResults={playSearchResults}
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
        resolveStubs={viewer?.resolve}
        fetchParts={isCloud ? cloud.fetchParts : discord.fetchParts}
        autoNext={isCloud || discord.config.autoNextPart !== false}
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
              <Text style={styles.modalTitle}>Vault Settings</Text>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setIsSettingsVisible(false)}>
                <Ionicons name="close" size={24} color="#888" />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={{ padding: 24, paddingTop: 0 }}
              showsVerticalScrollIndicator={false}>
              <View style={styles.modalSection}>
                <Text style={styles.sectionLabel}>DISPLAY RATIO</Text>
                <View style={styles.toggleContainer}>
                  <TouchableOpacity
                    style={[
                      styles.toggleButton,
                      defaultFit === 'contain' && styles.toggleButtonActive,
                    ]}
                    onPress={() => changeDefaultFit('contain')}>
                    <Ionicons
                      name="contract"
                      size={16}
                      color={defaultFit === 'contain' ? '#000' : '#888'}
                    />
                    <Text
                      style={[
                        styles.toggleLabel,
                        defaultFit === 'contain' && styles.toggleLabelActive,
                      ]}>
                      Original View
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.toggleButton,
                      defaultFit === 'cover' && styles.toggleButtonActive,
                    ]}
                    onPress={() => changeDefaultFit('cover')}>
                    <Ionicons
                      name="expand"
                      size={16}
                      color={defaultFit === 'cover' ? '#000' : '#888'}
                    />
                    <Text
                      style={[
                        styles.toggleLabel,
                        defaultFit === 'cover' && styles.toggleLabelActive,
                      ]}>
                      Fill Frame
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.modalSection}>
                <Text style={styles.sectionLabel}>PLAYBACK SPEED</Text>
                <View style={styles.toggleContainer}>
                  <TouchableOpacity
                    style={[
                      styles.toggleButton,
                      playbackSpeed === 1.5 && styles.toggleButtonActive,
                    ]}
                    onPress={() => changePlaybackSpeed(1.5)}>
                    <Text
                      style={[
                        styles.toggleLabel,
                        playbackSpeed === 1.5 && styles.toggleLabelActive,
                      ]}>
                      1.5x
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.toggleButton,
                      playbackSpeed === 2.0 && styles.toggleButtonActive,
                    ]}
                    onPress={() => changePlaybackSpeed(2.0)}>
                    <Text
                      style={[
                        styles.toggleLabel,
                        playbackSpeed === 2.0 && styles.toggleLabelActive,
                      ]}>
                      2.0x
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.modalSection}>
                <Text style={styles.sectionLabel}>SYNC ENGINE</Text>

                <TouchableOpacity
                  style={[styles.actionRow, isDiscord && styles.actionRowActive]}
                  onPress={openDiscordSettings}>
                  <View style={styles.actionRowLeft}>
                    <View
                      style={[
                        styles.iconCircle,
                        { backgroundColor: isDiscord ? '#5865F2' : '#262626' },
                      ]}>
                      <Ionicons name="logo-discord" size={16} color={isDiscord ? '#fff' : '#aaa'} />
                    </View>
                    <View>
                      <Text style={[styles.actionTitle, isDiscord && { color: '#000' }]}>
                        Channel Discord
                      </Text>
                      <Text style={[styles.actionSub, isDiscord && { color: '#444' }]}>
                        {discord.config.channels.length
                          ? `${discord.config.channels.length} channel tersambung`
                          : 'Putar media dari channel'}
                      </Text>
                    </View>
                  </View>
                  {isDiscord && <Ionicons name="checkmark-circle" size={24} color="#000" />}
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionRow, isPikpak && styles.actionRowActive, { marginTop: 10 }]}
                  onPress={openPikpakSettings}>
                  <View style={styles.actionRowLeft}>
                    <View
                      style={[
                        styles.iconCircle,
                        { backgroundColor: isPikpak ? '#ff8a3d' : '#262626' },
                      ]}>
                      <Ionicons name="cloud" size={16} color={isPikpak ? '#fff' : '#aaa'} />
                    </View>
                    <View>
                      <Text style={[styles.actionTitle, isPikpak && { color: '#000' }]}>
                        PikPak
                      </Text>
                      <Text style={[styles.actionSub, isPikpak && { color: '#444' }]}>
                        {pikpak.loggedIn
                          ? `${pikpak.username || 'Sudah masuk'} · ${pikpak.config.folderName}`
                          : 'Putar video dari akun PikPak'}
                      </Text>
                    </View>
                  </View>
                  {isPikpak && <Ionicons name="checkmark-circle" size={24} color="#000" />}
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.actionRow,
                    appMode === 'auto' && styles.actionRowActive,
                    { marginTop: 10 },
                  ]}
                  onPress={handleAutoScan}>
                  <View style={styles.actionRowLeft}>
                    <View
                      style={[
                        styles.iconCircle,
                        appMode === 'auto'
                          ? { backgroundColor: '#000' }
                          : { backgroundColor: '#262626' },
                      ]}>
                      <Ionicons
                        name="sync"
                        size={16}
                        color={appMode === 'auto' ? '#fff' : '#aaa'}
                      />
                    </View>
                    <View>
                      <Text style={[styles.actionTitle, appMode === 'auto' && { color: '#000' }]}>
                        Live OS Gallery
                      </Text>
                      <Text style={[styles.actionSub, appMode === 'auto' && { color: '#444' }]}>
                        Auto-syncs device changes
                      </Text>
                    </View>
                  </View>
                  {appMode === 'auto' && (
                    <Ionicons name="checkmark-circle" size={24} color="#000" />
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.actionRow,
                    appMode === 'manual' && styles.actionRowActive,
                    { marginTop: 10 },
                  ]}
                  onPress={handleManualPath}>
                  <View style={styles.actionRowLeft}>
                    <View
                      style={[
                        styles.iconCircle,
                        appMode === 'manual'
                          ? { backgroundColor: '#000' }
                          : { backgroundColor: '#262626' },
                      ]}>
                      <Ionicons
                        name="folder-open"
                        size={16}
                        color={appMode === 'manual' ? '#fff' : '#aaa'}
                      />
                    </View>
                    <View>
                      <Text style={[styles.actionTitle, appMode === 'manual' && { color: '#000' }]}>
                        Custom Vault
                      </Text>
                      <Text style={[styles.actionSub, appMode === 'manual' && { color: '#444' }]}>
                        Select videos manually
                      </Text>
                    </View>
                  </View>
                  {appMode === 'manual' && (
                    <Ionicons name="checkmark-circle" size={24} color="#000" />
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.actionRow,
                    {
                      marginTop: 10,
                      borderColor: 'rgba(255,255,255,0.05)',
                      backgroundColor: 'rgba(255,255,255,0.02)',
                    },
                  ]}
                  onPress={() => {
                    setIsSettingsVisible(false);
                    if (isRemote) remote.refresh();
                    else autoScanGallery(); // Forces a re-bind of all native URIs
                  }}>
                  <View style={styles.actionRowLeft}>
                    <View style={[styles.iconCircle, { backgroundColor: '#333' }]}>
                      <Ionicons name="refresh" size={16} color="#fff" />
                    </View>
                    <View>
                      <Text style={styles.actionTitle}>Refresh Media Bridge</Text>
                      <Text style={styles.actionSub}>Fixes "Blank Screen" if decoder hangs</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              </View>

              <View style={styles.modalSection}>
                <Text style={styles.sectionLabel}>UNDUHAN</Text>
                <TouchableOpacity
                  style={[styles.actionRow, { marginBottom: 10 }]}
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
                  }}>
                  <View style={styles.actionRowLeft}>
                    <View style={[styles.iconCircle, { backgroundColor: '#262626' }]}>
                      <Ionicons name="folder-open-outline" size={18} color="#fff" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.actionTitle}>Folder unduhan</Text>
                      <Text style={styles.actionSub} numberOfLines={2}>
                        {dlRoot}
                        {'\n'}Video dan gambar masuk ke subfolder Video dan Gambar. Tahan untuk
                        mengembalikan ke bawaan.
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color="#555" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionRow, { marginBottom: 10 }]}
                  onPress={() => openAllFilesSettings()}>
                  <View style={styles.actionRowLeft}>
                    <View style={[styles.iconCircle, { backgroundColor: '#262626' }]}>
                      <Ionicons
                        name={dlAccess ? 'shield-checkmark-outline' : 'shield-outline'}
                        size={18}
                        color={dlAccess ? '#7ee787' : '#fff'}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.actionTitle}>Akses semua file</Text>
                      <Text style={styles.actionSub}>
                        {dlAccess
                          ? 'Aktif: unduhan masuk ke folder di atas.'
                          : 'Belum aktif: unduhan masuk ke galeri. Ketuk, cari ReelOFF, lalu aktifkan.'}
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color="#555" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionRow, { marginBottom: 10 }]}
                  onPress={async () => {
                    const ok = await requestNotifications();
                    if (!ok) Linking.openSettings();
                    refreshDownloadSettings();
                  }}>
                  <View style={styles.actionRowLeft}>
                    <View style={[styles.iconCircle, { backgroundColor: '#262626' }]}>
                      <Ionicons
                        name={dlNotify ? 'notifications' : 'notifications-off-outline'}
                        size={18}
                        color={dlNotify ? '#7ee787' : '#fff'}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.actionTitle}>Notifikasi progres</Text>
                      <Text style={styles.actionSub}>
                        {dlNotify
                          ? 'Aktif: progres unduhan tampil di notifikasi.'
                          : 'Belum diizinkan. Ketuk untuk mengizinkan.'}
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color="#555" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.actionRow}
                  onPress={() => {
                    setIsSettingsVisible(false);
                    setDownloadsOpen(true);
                  }}>
                  <View style={styles.actionRowLeft}>
                    <View style={[styles.iconCircle, { backgroundColor: '#262626' }]}>
                      <Ionicons name="download-outline" size={18} color="#fff" />
                    </View>
                    <View>
                      <Text style={styles.actionTitle}>Daftar unduhan</Text>
                      <Text style={styles.actionSub}>Progres, jeda, lanjut, dan batalkan</Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color="#555" />
                </TouchableOpacity>
              </View>

              <View style={styles.modalSection}>
                <Text style={styles.sectionLabel}>CADANGAN</Text>
                <TouchableOpacity
                  style={[styles.actionRow, { marginBottom: 10 }]}
                  disabled={backupBusy}
                  onPress={handleExportBackup}>
                  <View style={styles.actionRowLeft}>
                    <View style={[styles.iconCircle, { backgroundColor: '#262626' }]}>
                      <Ionicons name="cloud-upload-outline" size={18} color="#fff" />
                    </View>
                    <View>
                      <Text style={styles.actionTitle}>Ekspor cadangan</Text>
                      <Text style={styles.actionSub}>Ke penyimpanan lokal atau Google Drive</Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color="#555" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.actionRow}
                  disabled={backupBusy}
                  onPress={handleImportBackup}>
                  <View style={styles.actionRowLeft}>
                    <View style={[styles.iconCircle, { backgroundColor: '#262626' }]}>
                      <Ionicons name="cloud-download-outline" size={18} color="#fff" />
                    </View>
                    <View>
                      <Text style={styles.actionTitle}>Impor cadangan</Text>
                      <Text style={styles.actionSub}>Dari file .reeloff (lokal atau Drive)</Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color="#555" />
                </TouchableOpacity>
              </View>

              <View style={styles.modalSection}>
                <Text style={styles.sectionLabel}>COMMUNITY</Text>
                <TouchableOpacity
                  style={[
                    styles.actionRow,
                    { borderStyle: 'dashed', borderColor: 'rgba(88, 101, 242, 0.5)' },
                  ]}
                  onPress={() => Linking.openURL('https://discord.gg/5QYH4xaS')}>
                  <View style={styles.actionRowLeft}>
                    <View style={[styles.iconCircle, { backgroundColor: '#5865F2' }]}>
                      <Ionicons name="logo-discord" size={16} color="#fff" />
                    </View>
                    <View>
                      <Text style={styles.actionTitle}>Join The Vault</Text>
                      <Text style={styles.actionSub}>Official Discord Community</Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color="#5865F2" />
                </TouchableOpacity>
              </View>

              <View style={styles.modalSection}>
                <Text style={styles.sectionLabel}>DANGER ZONE</Text>
                <TouchableOpacity style={styles.actionRowDanger} onPress={handleReset}>
                  <View style={[styles.iconCircle, { backgroundColor: 'rgba(255,59,48,0.1)' }]}>
                    <Ionicons name="trash-outline" size={20} color="#ff3b30" />
                  </View>
                  <View>
                    <Text style={[styles.actionLabel, { color: '#ff3b30' }]}>Wipe Vault Data</Text>
                    <Text style={styles.actionDesc}>Clear storage & start fresh.</Text>
                  </View>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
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
  syncOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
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
  buttonOutline: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.15)',
    paddingVertical: 16,
    paddingHorizontal: 30,
    borderRadius: 16,
    width: '85%',
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 12,
  },
  buttonOutlineText: {
    color: 'rgba(255,255,255,0.8)',
    fontWeight: '700',
    fontSize: 16,
    letterSpacing: -0.2,
  },
  emptyStateIcon: {
    marginBottom: 20,
    opacity: 0.5,
  },
  stepsContainer: {
    marginVertical: 30,
    marginBottom: 40,
    paddingHorizontal: 20,
    width: '100%',
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 12,
  },
  stepNumber: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  stepNumberText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },
  stepLabel: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 14,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: 'rgba(15, 15, 15, 0.85)',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 50, // Avoids iOS Home Indicator safely
    width: '100%',
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderTopWidth: 1,
    overflow: 'hidden',
  },
  dragHandle: {
    width: 40,
    height: 5,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 20,
    marginTop: -10,
  },
  settingsScreen: {
    flex: 1,
    backgroundColor: '#050505',
  },
  settingsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 30,
  },
  modalTitle: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '800',
  },
  closeButton: {
    backgroundColor: '#222',
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSection: {
    marginBottom: 24,
  },
  sectionLabel: {
    color: '#666',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 12,
  },
  toggleContainer: {
    flexDirection: 'row',
    backgroundColor: '#1a1a1a',
    borderRadius: 12,
    padding: 4,
  },
  toggleButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    gap: 6,
  },
  toggleButtonActive: {
    backgroundColor: '#fff',
  },
  toggleLabel: {
    color: '#888',
    fontWeight: '700',
    fontSize: 14,
  },
  toggleLabelActive: {
    color: '#000',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 16,
    backgroundColor: '#1a1a1a',
    borderWidth: 1,
    borderColor: '#262626',
  },
  actionRowActive: {
    backgroundColor: '#fff',
    borderColor: '#fff',
  },
  actionRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTitle: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 2,
  },
  actionSub: {
    color: '#777',
    fontSize: 12,
    fontWeight: '500',
  },
  resetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 59, 48, 0.1)',
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 59, 48, 0.2)',
  },
  resetButtonText: {
    color: '#ff3b30',
    fontWeight: '700',
    fontSize: 14,
  },
  pickerContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#222',
  },
  pickerTitle: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
  },
  pickerCancel: {
    color: '#888',
    fontSize: 16,
  },
  pickerDone: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
  pickerItem: {
    flex: 1 / 3,
    aspectRatio: 1,
    padding: 1,
  },
  pickerImage: {
    width: '100%',
    height: '100%',
    backgroundColor: '#111',
  },
  selectionOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
