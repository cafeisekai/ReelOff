import { requireNativeView } from 'expo';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet } from 'react-native';

import { fitsWhole } from './imageTiers';
import Files from '../../data/files';
import { prepareStream } from '../../data/network';

// Tampilan Android kita (KanvasGambar.kt): hanya bagian yang terlihat yang dibaca, setajam layar.
const TiledView = Files && Platform.OS === 'android' ? requireNativeView('ReeloffFiles') : null;

/**
 * File gambar asli pada resolusi sebenarnya, untuk ditaruh di dalam ZoomableView.
 * onReady({ width, height, real }): sudah tampil; real = pikselnya utuh, bisa dilihat 1:1.
 * onProgress({ loaded, total }): byte. onBusy(bool): petak yang lebih tajam sedang dibaca.
 * onFailed({ tooLarge }).
 */
export default function OriginalImage({
  image,
  contentFit,
  onReady,
  onProgress,
  onBusy,
  onFailed,
}) {
  const [whole, setWhole] = useState(!TiledView);
  // Internet Archive membatasi kecepatan per sambungan, jadi file besar diambil bersamaan.
  useEffect(() => {
    prepareStream();
  }, []);

  if (!whole) {
    return (
      <TiledView
        uri={image.uri}
        fit={contentFit}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        onReady={({ nativeEvent: e }) => onReady({ width: e.width, height: e.height, real: true })}
        onProgress={({ nativeEvent: e }) => onProgress?.(e)}
        onBusy={({ nativeEvent: e }) => onBusy?.(e.busy)}
        onFailed={({ nativeEvent: e }) => {
          // Jenis file yang tidak bisa dibaca per bagian: coba cara biasa.
          if (e.tooLarge) onFailed({ tooLarge: true });
          else setWhole(true);
        }}
      />
    );
  }
  const real = fitsWhole(image.w, image.h);
  return (
    <Image
      source={{ uri: image.uri }}
      style={StyleSheet.absoluteFill}
      contentFit={contentFit}
      cachePolicy="disk"
      allowDownscaling={!real}
      onLoad={({ source }) =>
        onReady({ width: image.w || source?.width, height: image.h || source?.height, real })
      }
      onError={() => onFailed({ tooLarge: false })}
    />
  );
}
