import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useNav } from '../../shell/nav';
import Header from '../../ui/Header';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { RADIUS, SPACE } from '../../ui/tokens';
import { formatBytes } from '../downloads/downloadPlan';
import ZoomableView from '../feed/ZoomableView';
import { originalFor } from '../feed/imageTiers';

/** Foto pemeran ukuran asli: bisa dicubit. Versi sedang tampil dulu selagi aslinya diambil. */
export default function PhotoScreen({ photo, name }) {
  const { c } = useTheme();
  const { back } = useNav();
  const [state, setState] = useState('loading'); // loading | ready | failed
  const original = originalFor({
    uri: photo.medium,
    originalUri: photo.original,
    width: photo.width,
    height: photo.height,
  });
  return (
    <View style={[styles.flex, { backgroundColor: c.photo }]}>
      <View style={[styles.head, { backgroundColor: c.bg }]}>
        <Header title={name} onBack={back} />
      </View>
      <View style={styles.stage}>
        <ZoomableView natural={{ w: original.w, h: original.h }}>
          <Image
            source={{ uri: photo.medium }}
            contentFit="contain"
            cachePolicy="memory-disk"
            style={[StyleSheet.absoluteFill, state === 'ready' && styles.hidden]}
          />
          {state !== 'failed' && (
            <Image
              source={{ uri: original.uri }}
              contentFit="contain"
              cachePolicy="disk"
              allowDownscaling={!original.fullDecode}
              onLoad={() => setState('ready')}
              onError={() => setState('failed')}
              style={StyleSheet.absoluteFill}
            />
          )}
        </ZoomableView>
      </View>
      {state !== 'ready' && (
        <View style={[styles.note, { backgroundColor: c.card }]} pointerEvents="none">
          {state === 'loading' && <ActivityIndicator size="small" color={c.muted} />}
          <Txt kind="caption">
            {state === 'failed'
              ? 'Foto asli gagal dimuat.'
              : `Memuat foto asli${photo.size ? ` · ${formatBytes(photo.size)}` : ''}`}
          </Txt>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { zIndex: 1 },
  stage: { flex: 1, overflow: 'hidden' },
  // Foto transparan: versi sedang tidak boleh terlihat di belakang yang asli.
  hidden: { opacity: 0 },
  note: {
    position: 'absolute',
    bottom: 48,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.s,
    paddingHorizontal: SPACE.l,
    paddingVertical: SPACE.s,
    borderRadius: RADIUS.pill,
    zIndex: 2,
  },
});
