import { useEffect, useImperativeHandle, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { sizeText } from './zoomMath';
import Txt from '../../ui/Txt';
import { OVER, RADIUS, SIZE, SPACE } from '../../ui/tokens';
import { formatBytes } from '../downloads/downloadPlan';

const SHOWN_MS = 4000;

/**
 * Keterangan di atas gambar asli: kemajuan unduhan, ukuran sebenarnya, persen zoom (100% = 1:1),
 * dan tombol 1:1. Persennya dikirim lewat ref, supaya gambarnya tidak ikut digambar ulang.
 */
export default function ZoomInfo({ ref, state, size, progress, busy, onPixel, style }) {
  const [zoom, setZoom] = useState({ percent: 0, zoomed: false });
  useImperativeHandle(ref, () => ({
    show: (percent, zoomed) =>
      setZoom((z) => (z.percent === percent && z.zoomed === zoomed ? z : { percent, zoomed })),
  }));
  // Ukuran asli dan pesan gagal tampil sebentar walau tidak dizoom.
  const [recent, setRecent] = useState(false);
  useEffect(() => {
    if (state !== 'ready' && state !== 'failed' && state !== 'tooLarge') return undefined;
    setRecent(true);
    const timer = setTimeout(() => setRecent(false), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [state]);

  if (state === 'idle' || (state !== 'loading' && !recent && !(state === 'ready' && zoom.zoomed)))
    return null;

  let text;
  if (state === 'loading') {
    const { loaded, total } = progress || {};
    text =
      total > 0
        ? `Memuat asli ${Math.floor((loaded / total) * 100)}% · ${formatBytes(total)}`
        : 'Memuat asli…';
  } else if (state === 'tooLarge') text = 'Memori HP tidak cukup untuk ukuran asli.';
  else if (state === 'failed') text = 'Versi asli gagal dimuat.';
  else text = [size && sizeText(size.w, size.h), `${zoom.percent}%`].filter(Boolean).join(' · ');

  const exact = zoom.percent === 100;
  return (
    <View style={[styles.wrap, style]} pointerEvents="box-none">
      <View style={styles.pill}>
        {(state === 'loading' || (state === 'ready' && busy)) && (
          <ActivityIndicator size="small" color={OVER.white} />
        )}
        <Txt kind="caption" weight={600} color={OVER.white} style={styles.digits}>
          {text}
        </Txt>
        {state === 'ready' && !!onPixel && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={exact ? 'Kembali ke ukuran layar' : 'Zoom 1 banding 1'}
            hitSlop={(SIZE.touch - 26) / 2}
            onPress={() => onPixel(!exact)}
            style={[styles.one, exact && styles.on]}>
            <Txt kind="caption" weight={700} color={exact ? OVER.black : OVER.white}>
              1:1
            </Txt>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 5 },
  pill: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.s,
    paddingLeft: SPACE.m,
    paddingRight: SPACE.s,
    borderRadius: RADIUS.pill,
    backgroundColor: OVER.chip,
    borderWidth: 1,
    borderColor: OVER.hair,
  },
  digits: { fontVariant: ['tabular-nums'], paddingRight: SPACE.xs },
  one: {
    height: 26,
    justifyContent: 'center',
    paddingHorizontal: SPACE.s,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
    borderColor: OVER.white,
  },
  on: { backgroundColor: OVER.white },
});
