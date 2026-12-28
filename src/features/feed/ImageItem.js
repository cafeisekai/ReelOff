import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import ImageCarousel from './ImageCarousel';
import ZoomPicture from './ZoomPicture';

// Gambar: ketuk = ganti rasio, ketuk dua kali = zoom cepat (atau kembali), tahan = mode fokus.
export default function ImageItem({
  asset,
  defaultFit,
  onToggleFocus,
  isActive,
  onSlideChange,
  onZoomLock,
}) {
  const [contentFit, setContentFit] = useState(defaultFit);
  // Rasio di Pengaturan berubah (atau baru selesai dibaca): item yang sudah tampil ikut berubah.
  useEffect(() => {
    setContentFit(defaultFit);
  }, [defaultFit]);
  // The pictures of a carousel; of one post.
  const images = asset.images;
  const lastTap = useRef(null);

  const handleTap = (e, zoom) => {
    const now = Date.now();
    const { pageX, pageY } = e.nativeEvent;
    if (lastTap.current && now - lastTap.current < 300) {
      lastTap.current = null;
      zoom?.quick(pageX, pageY);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } else {
      lastTap.current = now;
      setTimeout(() => {
        if (lastTap.current === now) {
          setContentFit((prev) => (prev === 'cover' ? 'contain' : 'cover'));
        }
      }, 300);
    }
  };

  const handleLongPress = () => {
    onToggleFocus?.();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };
  // Several numbered pictures in one post: swipe sideways, with page dots.
  const isCarousel = images?.length > 1;

  return (
    <View style={styles.fill}>
      {isCarousel ? (
        <ImageCarousel
          images={images}
          contentFit={contentFit}
          onPress={handleTap}
          onLongPress={handleLongPress}
          onIndexChange={onSlideChange}
          onLockChange={onZoomLock}
          active={isActive}
        />
      ) : (
        <ZoomPicture
          image={asset}
          contentFit={contentFit}
          active={isActive}
          onPress={handleTap}
          onLongPress={handleLongPress}
          onLockChange={onZoomLock}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { width: '100%', height: '100%' } });
