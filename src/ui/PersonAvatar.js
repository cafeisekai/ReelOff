import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import Icon from './Icon';
import Txt from './Txt';
import { useTheme } from './theme';

const firstLetter = (name) => (Array.from(String(name || '').trim())[0] || '?').toUpperCase();

/** Tanda kreator: ikon video kecil di pojok kanan bawah fotonya. */
export function CreatorBadge({ size, style }) {
  const { c } = useTheme();
  return (
    <View
      pointerEvents="none"
      style={[
        styles.badge,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: c.bg },
        style,
      ]}>
      <Icon name="video-isi" size={size * 0.62} color="text" />
    </View>
  );
}

/**
 * Foto pemeran (bulat) atau kreator (`square`: kotak bersudut bulat dengan ikon video). Tanpa
 * foto, atau bila gagal dimuat, memakai huruf depan namanya.
 */
export default function PersonAvatar({ name, url, size = 48, square, style }) {
  const { c } = useTheme();
  const [failed, setFailed] = useState(null);
  const show = !!url && failed !== url;
  const badge = Math.max(16, Math.round(size * 0.32));
  return (
    <View style={[{ width: size, height: size }, style]}>
      <View
        style={[
          styles.photo,
          // Fotonya bisa transparan, jadi latarnya selalu diberi warna.
          { borderRadius: square ? size / 4 : size / 2, backgroundColor: c.photo },
        ]}>
        {show ? (
          <Image
            source={{ uri: url }}
            contentFit="cover"
            cachePolicy="memory-disk"
            recyclingKey={url}
            onError={() => setFailed(url)}
            style={StyleSheet.absoluteFill}
          />
        ) : (
          <Txt
            weight={700}
            maxFontSizeMultiplier={1}
            style={{ fontSize: size * 0.42, lineHeight: size * 0.54 }}>
            {firstLetter(name)}
          </Txt>
        )}
      </View>
      {square && <CreatorBadge size={badge} style={{ right: -badge / 5, bottom: -badge / 5 }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { flex: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
});
