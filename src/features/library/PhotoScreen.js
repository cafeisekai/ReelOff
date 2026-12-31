import { Image } from 'expo-image';
import { useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useData } from '../../data/DataProvider';
import { useNav } from '../../shell/nav';
import Header from '../../ui/Header';
import { useTheme } from '../../ui/theme';
import { SPACE } from '../../ui/tokens';
import OriginalImage from '../feed/OriginalImage';
import ZoomInfo from '../feed/ZoomInfo';
import ZoomableView from '../feed/ZoomableView';
import { previewFor } from '../feed/imageTiers';
import { useOriginal } from '../feed/useOriginal';
import { LockedScreen } from '../kunci/Locked';

/** Foto pemeran atau kreator ukuran asli. Versi sedang tampil dulu selagi aslinya diambil. */
export default function PhotoScreen({ photo, name }) {
  const { c } = useTheme();
  const { back } = useNav();
  const { locked } = useData();
  const asli = useOriginal('loading');
  const preview = previewFor({ uri: photo.medium, width: photo.width, height: photo.height });
  const lastTap = useRef(0);
  const onPress = (e) => {
    const { pageX, pageY } = e.nativeEvent;
    const twice = Date.now() - lastTap.current < 300;
    lastTap.current = twice ? 0 : Date.now();
    if (twice) asli.zoom.ref.current?.quick(pageX, pageY);
  };
  if (locked) return <LockedScreen />;
  return (
    <View style={[styles.flex, { backgroundColor: c.photo }]}>
      <View style={[styles.head, { backgroundColor: c.bg }]}>
        <Header title={name} onBack={back} />
      </View>
      <View style={styles.stage}>
        <ZoomableView {...asli.zoom} natural={asli.size || preview} exact={!!asli.size?.real}>
          <Pressable accessibilityLabel="Foto" style={StyleSheet.absoluteFill} onPress={onPress}>
            <Image
              source={{ uri: photo.medium }}
              contentFit="contain"
              cachePolicy="memory-disk"
              // Foto transparan: versi sedang tidak boleh terlihat di belakang yang asli.
              style={[StyleSheet.absoluteFill, asli.ready && styles.hidden]}
            />
            {asli.shown && (
              <OriginalImage
                image={{ uri: photo.original, w: photo.width, h: photo.height }}
                contentFit="contain"
                {...asli.view}
              />
            )}
          </Pressable>
        </ZoomableView>
        <ZoomInfo {...asli.info} style={styles.info} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { zIndex: 1 },
  stage: { flex: 1, overflow: 'hidden' },
  hidden: { opacity: 0 },
  info: { bottom: 48 + SPACE.s },
});
