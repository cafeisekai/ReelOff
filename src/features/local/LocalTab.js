import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { useLocal } from './LocalProvider';
import { usePrefs } from '../../data/PrefsProvider';
import { useNav, useScreenActive } from '../../shell/nav';
import Empty from '../../ui/Empty';
import { FeedTheme } from '../../ui/theme';
import { OVER } from '../../ui/tokens';
import VideoFeed from '../feed/VideoFeed';

/** Feed media dari HP. Selalu gelap, seperti Feed. */
export default function LocalTab({ active, onFocusModeChange }) {
  const { open } = useNav();
  const screen = useScreenActive();
  const local = useLocal();
  const { prefs } = usePrefs();
  const on = active ?? screen;
  const { refresh } = local;

  // Setiap kembali ke tab ini daftarnya dibaca lagi (unduhan baru, folder baru).
  useEffect(() => {
    if (on) refresh();
  }, [on, refresh]);

  let body;
  if (local.items.length) {
    body = (
      <VideoFeed
        key={local.feedVersion}
        videos={local.items}
        defaultFit={prefs.fit}
        playbackSpeed={prefs.speed}
        onVideoDeleted={local.hideItem}
        onFocusModeChange={onFocusModeChange}
        suspended={!on}
      />
    );
  } else if (local.status === 'permission') {
    body = (
      <Empty
        icon="phone-portrait-outline"
        title="Tonton media di HP"
        text="ReelOFF perlu izin untuk membaca video dan gambar di folder pilihanmu."
        action="Beri izin"
        onAction={local.requestPermission}
      />
    );
  } else if (local.status === 'loading') {
    body = <Empty loading />;
  } else {
    body = (
      <Empty
        icon="folder-open-outline"
        title="Belum ada media"
        text="Tidak ada video atau gambar di folder yang dipilih."
        action="Pilih folder"
        onAction={() => open('localFolders')}
      />
    );
  }

  return (
    <View style={styles.root}>
      <FeedTheme>{body}</FeedTheme>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, backgroundColor: OVER.black },
});
