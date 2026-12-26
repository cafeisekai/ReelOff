import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import Txt from './Txt';
import { useTheme } from './theme';

const firstLetter = (name) => (Array.from(String(name || '').trim())[0] || '?').toUpperCase();

/** Foto pemeran berbentuk bulat; tanpa foto (atau gagal dimuat) memakai huruf depan namanya. */
export default function PersonAvatar({ name, url, size = 48, style }) {
  const { c } = useTheme();
  const [failed, setFailed] = useState(null);
  const show = !!url && failed !== url;
  return (
    <View
      style={[
        styles.circle,
        // Fotonya bisa transparan, jadi latarnya selalu diberi warna.
        { width: size, height: size, borderRadius: size / 2, backgroundColor: c.photo },
        style,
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
  );
}

const styles = StyleSheet.create({
  circle: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
