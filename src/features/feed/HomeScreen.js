import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import TopBar from './TopBar';
import VideoFeed from './VideoFeed';
import { useData } from '../../data/DataProvider';
import { usePrefs } from '../../data/PrefsProvider';
import { useNav, useScreenActive } from '../../shell/nav';
import Empty from '../../ui/Empty';
import { FeedTheme, useTheme } from '../../ui/theme';
import { OVER, SIZE } from '../../ui/tokens';
import { initDownloads } from '../downloads/downloadManager';
import Locked from '../kunci/Locked';
import LikedTab from '../library/LikedTab';
import LocalTab from '../local/LocalTab';

/**
 * Isi tab Feed: daftar dari server, atau keadaan terkunci, memuat, kosong, dan gagal. Gagal menyinkronkan
 * selagi daftar tersimpan tampil tidak mengeluarkan pengguna dari feed.
 */
function CloudFeed({ suspended, onFocusModeChange }) {
  const { open } = useNav();
  const cloud = useData();
  const { prefs } = usePrefs();

  if (cloud.locked) return <Locked />;
  if (!cloud.items.length) {
    return cloud.loading ? (
      <Empty loading title="Memuat daftar" />
    ) : (
      <Empty
        icon={cloud.error ? 'cloud-off' : 'film'}
        title={cloud.error ? 'Gagal memuat' : 'Belum ada media'}
        text={cloud.error ? 'Periksa internet, lalu coba lagi.' : undefined}
        action="Muat ulang"
        onAction={cloud.refresh}
      />
    );
  }
  return (
    <VideoFeed
      key={cloud.feedVersion}
      videos={cloud.items}
      defaultFit={prefs.fit}
      playbackSpeed={prefs.speed}
      onVideoDeleted={cloud.hideItem}
      onFocusModeChange={onFocusModeChange}
      playlist={{
        autoNext: false,
        fetchParts: cloud.fetchParts,
        partCount: cloud.partCount,
        onOpen: (asset) => open('playlist', { asset }),
      }}
      suspended={suspended}
    />
  );
}

export default function HomeScreen() {
  const { homeTab } = useNav();
  const active = useScreenActive();
  const { c } = useTheme();
  const { top } = useSafeAreaInsets();
  const [feedFocus, setFeedFocus] = useState(false);
  const [localFocus, setLocalFocus] = useState(false);
  const liked = homeTab === 'liked';
  const focus = (homeTab === 'feed' && feedFocus) || (homeTab === 'local' && localFocus);

  useEffect(() => {
    initDownloads();
  }, []);
  useEffect(() => {
    if (homeTab !== 'local') setLocalFocus(false);
  }, [homeTab]);

  return (
    <View style={styles.root}>
      {/* Feed tetap terpasang saat tertutup, supaya posisinya tidak hilang. */}
      <FeedTheme>
        <CloudFeed suspended={!active || homeTab !== 'feed'} onFocusModeChange={setFeedFocus} />
      </FeedTheme>
      {liked && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]}>
          <LikedTab topSpace={top + SIZE.topBar} />
        </View>
      )}
      {homeTab === 'local' && (
        <View style={[StyleSheet.absoluteFill, styles.root]}>
          <FeedTheme>
            <LocalTab active={active} onFocusModeChange={setLocalFocus} />
          </FeedTheme>
        </View>
      )}
      {!focus && <TopBar themed={liked} />}
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: OVER.black } });
