import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import BottomNav from './BottomNav';
import { ScreenActive, useNav } from './nav';
import { useData } from '../data/DataProvider';
import { clearDot, useDots } from '../data/dots';
import DownloadsScreen from '../features/downloads/DownloadsScreen';
import HomeScreen from '../features/feed/HomeScreen';
import PlayerScreen from '../features/feed/PlayerScreen';
import KeySheet from '../features/kunci/KeySheet';
import CollectionScreen from '../features/library/CollectionScreen';
import CollectionsScreen from '../features/library/CollectionsScreen';
import CreatorScreen from '../features/library/CreatorScreen';
import HistoryRecorder from '../features/library/HistoryRecorder';
import HistoryScreen from '../features/library/HistoryScreen';
import PersonScreen from '../features/library/PersonScreen';
import PhotoScreen from '../features/library/PhotoScreen';
import LocalFolderScreen from '../features/local/LocalFolderScreen';
import LocalFoldersScreen from '../features/local/LocalFoldersScreen';
import { useLocal } from '../features/local/LocalProvider';
import PrivacyGuard from '../features/local/PrivacyGuard';
import SearchScreen from '../features/search/SearchScreen';
import CacheScreen from '../features/settings/CacheScreen';
import LicensesScreen from '../features/settings/LicensesScreen';
import SettingsScreen from '../features/settings/SettingsScreen';
import NotesScreen from '../features/update/NotesScreen';
import UpdateHost from '../features/update/UpdateHost';
import { DialogHost } from '../ui/dialog';
import { FeedTheme, useTheme } from '../ui/theme';
import { ToastHost } from '../ui/toast';

const SCREENS = {
  search: SearchScreen,
  creator: CreatorScreen,
  person: PersonScreen,
  photo: PhotoScreen,
  playlist: PlayerScreen,
  player: PlayerScreen,
  collection: CollectionScreen,
  history: HistoryScreen,
  localFolder: LocalFolderScreen,
  localFolders: LocalFoldersScreen,
  cache: CacheScreen,
  notes: NotesScreen,
  licenses: LicensesScreen,
};
const PLAYERS = new Set(['player', 'playlist']);
const TAB_SCREENS = {
  collections: CollectionsScreen,
  downloads: DownloadsScreen,
  settings: SettingsScreen,
};

/** Layar tumpukan: masuk dari kanan (pemutar dari bawah). */
function StackLayer({ entry, active }) {
  const { c } = useTheme();
  const at = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.timing(at, { toValue: 0, duration: 200, useNativeDriver: true }).start();
  }, [at]);
  const Screen = SCREENS[entry.name];
  const isPlayer = PLAYERS.has(entry.name);
  const move = at.interpolate({ inputRange: [0, 1], outputRange: [0, isPlayer ? 160 : 80] });
  const body = <Screen {...entry.params} />;
  return (
    <Animated.View
      style={[
        styles.stack,
        {
          backgroundColor: c.bg,
          opacity: at.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
        },
        { transform: [isPlayer ? { translateY: move } : { translateX: move }] },
      ]}>
      <ScreenActive value={active}>{isPlayer ? <FeedTheme>{body}</FeedTheme> : body}</ScreenActive>
    </Animated.View>
  );
}

export default function AppShell({ onRestored }) {
  const nav = useNav();
  const { c, dark } = useTheme();
  const cloud = useData();
  const local = useLocal();
  const dots = useDots();
  const { tab, homeTab, stack } = nav;

  const top = stack[stack.length - 1];
  const onFeed = !top && tab === 'home' && homeTab !== 'liked';
  const darkScreen = onFeed || PLAYERS.has(top?.name);

  // Titik merah hilang saat layarnya dibuka (juga bila bertambah selagi layar itu terbuka).
  useEffect(() => {
    if (top) return;
    if (tab === 'home' && homeTab === 'liked' && dots.liked) clearDot('liked');
    if (tab === 'collections' && dots.collections) clearDot('collections');
    if (tab === 'downloads' && dots.downloads) clearDot('downloads');
  }, [top, tab, homeTab, dots]);

  // Tombol tengah. Di Beranda: segarkan dan acak. Di layar lain: pindah ke Feed dulu.
  const refresh = () => {
    if (tab === 'home' && homeTab === 'local') return local.refresh(true);
    if (!(tab === 'home' && homeTab === 'feed')) nav.setHomeTab('feed');
    return cloud.refresh();
  };

  const TabScreen = TAB_SCREENS[tab];
  const bar = (
    <BottomNav
      tab={tab}
      onTab={nav.setTab}
      onRefresh={refresh}
      refreshing={tab === 'home' && homeTab === 'local' ? local.loading : cloud.loading}
      dots={dots}
    />
  );

  return (
    <View style={[styles.root, { backgroundColor: c.bg }]}>
      <StatusBar style={darkScreen || dark ? 'light' : 'dark'} />
      <View style={styles.root}>
        {/* Beranda tetap terpasang supaya posisi feed tidak hilang. */}
        <View style={styles.home}>
          <ScreenActive value={!top && tab === 'home'}>
            <HomeScreen />
          </ScreenActive>
        </View>
        {TabScreen && (
          <View style={[styles.tab, { backgroundColor: c.bg }]}>
            <ScreenActive value={!top}>
              <TabScreen onRestored={onRestored} />
            </ScreenActive>
          </View>
        )}
      </View>
      {onFeed || (top && tab === 'home' && homeTab !== 'liked') ? (
        <FeedTheme>{bar}</FeedTheme>
      ) : (
        bar
      )}
      {stack.map((entry, i) => (
        <StackLayer key={entry.key} entry={entry} active={i === stack.length - 1} />
      ))}
      <HistoryRecorder />
      <PrivacyGuard />
      <UpdateHost />
      <KeySheet />
      <DialogHost />
      <ToastHost />
    </View>
  );
}

// Tiap lapisan wajib punya zIndex sendiri. Tanpa itu Android melebur View pembungkusnya, dan isi
// ber-zIndex (bilah atas Beranda, keterangan feed) menembus layar yang seharusnya menutupinya.
const layer = (zIndex) => ({ ...StyleSheet.absoluteFillObject, zIndex });
const styles = StyleSheet.create({
  root: { flex: 1, zIndex: 0 },
  home: layer(0),
  tab: layer(1),
  stack: layer(2),
});
