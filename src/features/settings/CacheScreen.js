import { Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import { clearVideoCacheAsync, getCurrentVideoCacheSize, setVideoCacheSizeAsync } from 'expo-video';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePrefs } from '../../data/PrefsProvider';
import Files from '../../data/files';
import { withoutPlayers } from '../../data/playerGate';
import { useNav } from '../../shell/nav';
import { Button } from '../../ui/Empty';
import Header from '../../ui/Header';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { RADIUS, SIZE, SPACE } from '../../ui/tokens';
import { formatSize } from '../update/logika';

const LIMITS = [
  [512, '512 MB'],
  [1024, '1 GB'],
  [2048, '2 GB'],
];
// Nama folder cache gambar bawaan Glide (dipakai expo-image).
const IMAGE_CACHE = 'image_manager_disk_cache';
// File gambar asli dari tombol HD (SimpananGambar.kt).
const ORIGINAL_CACHE = 'gambar-asli';
// Indeks video (GudangIndeks.kt), terpisah dari cache expo-video.
const INDEX_CACHE = 'indeks-video';

const dirSize = (name) => {
  const cache = decodeURIComponent((Paths.cache.uri || Paths.cache).replace(/^file:\/\//, ''));
  return Files.dirSize(`${cache.replace(/\/$/, '')}/${name}`);
};

async function videoSize() {
  try {
    return getCurrentVideoCacheSize() + (await dirSize(INDEX_CACHE).catch(() => 0));
  } catch (_) {
    return null;
  }
}

async function imageSize() {
  try {
    return (await Promise.all([IMAGE_CACHE, ORIGINAL_CACHE].map(dirSize))).reduce(
      (a, b) => a + b,
      0
    );
  } catch (_) {
    return null;
  }
}

export default function CacheScreen() {
  const { c } = useTheme();
  const { back } = useNav();
  const { bottom } = useSafeAreaInsets();
  const { prefs, setPref } = usePrefs();
  const [sizes, setSizes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const measure = useCallback(
    async () => setSizes({ video: await videoSize(), image: await imageSize() }),
    []
  );
  useEffect(() => {
    measure();
  }, [measure]);

  const run = async (task, done, failed) => {
    setBusy(true);
    setMessage('');
    try {
      await task();
      setMessage(done);
    } catch (_) {
      setMessage(failed);
    }
    await measure();
    setBusy(false);
  };

  const setLimit = (mb) => {
    setPref('cacheLimitMb', mb);
    run(
      () => withoutPlayers(() => setVideoCacheSizeAsync(mb * 1024 * 1024)),
      'Batas disimpan.',
      'Batas baru berlaku setelah aplikasi dibuka lagi.'
    );
  };
  const clear = () =>
    run(
      async () => {
        await withoutPlayers(clearVideoCacheAsync);
        await Files?.clearIndexes?.();
        await Image.clearDiskCache();
        await Image.clearMemoryCache();
        await Files?.clearOriginals?.();
      },
      'Cache sudah dikosongkan.',
      'Cache tidak bisa dikosongkan. Coba lagi.'
    );

  const line = (title, bytes) => (
    <View style={styles.line}>
      <Txt>{title}</Txt>
      <Txt color="muted">{!sizes ? 'Menghitung…' : bytes == null ? '–' : formatSize(bytes)}</Txt>
    </View>
  );

  return (
    <View style={[styles.flex, { backgroundColor: c.bgSoft }]}>
      <Header title="Penyimpanan dan cache" onBack={back} />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: bottom + SPACE.xl }]}>
        <View style={[styles.card, { backgroundColor: c.card }]}>
          {line('Cache video', sizes?.video)}
          {line('Cache gambar', sizes?.image)}
        </View>

        <Txt kind="caption" weight={600} color="muted">
          Batas cache video
        </Txt>
        <View style={[styles.segment, { backgroundColor: c.input }]}>
          {LIMITS.map(([mb, label]) => {
            const on = prefs.cacheLimitMb === mb;
            return (
              <Pressable
                key={mb}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                disabled={busy}
                onPress={() => setLimit(mb)}
                style={[styles.option, on && { backgroundColor: c.card }]}>
                <Txt color={on ? 'text' : 'muted'} weight={on ? 700 : 500}>
                  {label}
                </Txt>
              </Pressable>
            );
          })}
        </View>

        <Button title="Kosongkan" disabled={busy} onPress={clear} style={styles.button} />
        <Txt kind="caption" color="muted" style={styles.center}>
          Koleksi, riwayat, dan unduhan tidak ikut terhapus.
        </Txt>
        {!!message && (
          <Txt kind="caption" style={styles.center}>
            {message}
          </Txt>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { paddingHorizontal: SPACE.l, paddingTop: SPACE.m, gap: SPACE.m },
  card: { borderRadius: RADIUS.m, paddingHorizontal: SPACE.l, paddingVertical: SPACE.xs },
  line: {
    minHeight: SIZE.touch + 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  segment: { flexDirection: 'row', borderRadius: RADIUS.m, padding: 3 },
  option: {
    flex: 1,
    minHeight: SIZE.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.m,
  },
  button: { marginTop: SPACE.m },
  center: { textAlign: 'center' },
});
