import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHeartBurst } from './HeartBurst';
import ImageCarousel from './ImageCarousel';
import ZoomPicture from './ZoomPicture';

// Still image: double-tap to like, long-press to hide UI.
export default function ImageItem({
  asset,
  defaultFit,
  onDoubleTapLike,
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
  const [burstHeart, heart] = useHeartBurst();
  const lastTap = useRef(null);

  const handleTap = (e) => {
    const now = Date.now();
    const { locationX, locationY } = e.nativeEvent;
    if (lastTap.current && now - lastTap.current < 300) {
      lastTap.current = null;
      onDoubleTapLike();
      burstHeart(locationX, locationY);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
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
      {heart}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { width: '100%', height: '100%' } });
