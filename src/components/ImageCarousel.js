import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

const MAX_DOTS = 7;

/**
 * Page indicator like TikTok's photo posts: small dots, the current one bright and a
 * little bigger. With more images than fit, only a window around the current one is
 * shown and the dots at the edges of that window shrink to hint that there is more.
 */
export function PageDots({ count, index }) {
  if (count < 2) return null;
  const shown = Math.min(count, MAX_DOTS);
  const start = Math.max(0, Math.min(index - Math.floor(shown / 2), count - shown));
  const dots = [];
  for (let i = start; i < start + shown; i++) {
    const edge =
      shown < count && ((i === start && start > 0) || (i === start + shown - 1 && i < count - 1));
    const size = i === index ? 8 : edge ? 4 : 6;
    dots.push(
      <View
        key={i}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: i === index ? '#fff' : 'rgba(255,255,255,0.45)',
        }}
      />
    );
  }
  return (
    <View style={styles.dotsWrap} pointerEvents="none">
      <View style={styles.dots}>{dots}</View>
    </View>
  );
}

function Page({ image, width, height, contentFit, onPress, onLongPress }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <Pressable
      style={{ width, height }}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={400}>
      <Image
        source={{ uri: image.uri }}
        style={StyleSheet.absoluteFill}
        resizeMode={contentFit === 'cover' ? 'cover' : 'contain'}
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
      />
      {!loaded && !failed && (
        <View style={styles.center} pointerEvents="none">
          <ActivityIndicator size="large" color="rgba(255,255,255,0.85)" />
        </View>
      )}
      {failed && (
        <View style={styles.center} pointerEvents="none">
          <Ionicons name="image-outline" size={42} color="rgba(255,255,255,0.6)" />
          <Text style={styles.errorText}>Gambar gagal dimuat.</Text>
        </View>
      )}
    </Pressable>
  );
}

/**
 * Swipe sideways through the images of one post. The taps (like, fit toggle, focus mode)
 * are handled by the caller through `onPress` / `onLongPress`, which receive the event.
 */
export default function ImageCarousel({ images, contentFit, onPress, onLongPress }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [index, setIndex] = useState(0);
  const listRef = useRef(null);

  // Warm up the next picture so the swipe does not land on a spinner.
  useEffect(() => {
    const next = images[index + 1];
    if (next) Image.prefetch(next.uri).catch(() => {});
  }, [images, index]);

  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size.w > 0 && (
        <FlatList
          ref={listRef}
          data={images}
          horizontal
          pagingEnabled
          nestedScrollEnabled
          disableIntervalMomentum
          showsHorizontalScrollIndicator={false}
          keyExtractor={(im) => im.id}
          getItemLayout={(_, i) => ({ length: size.w, offset: size.w * i, index: i })}
          initialNumToRender={1}
          windowSize={3}
          maxToRenderPerBatch={2}
          onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / size.w))}
          renderItem={({ item }) => (
            <Page
              image={item}
              width={size.w}
              height={size.h}
              contentFit={contentFit}
              onPress={onPress}
              onLongPress={onLongPress}
            />
          )}
        />
      )}
      <PageDots count={images.length} index={index} />
    </View>
  );
}

const styles = StyleSheet.create({
  dotsWrap: { position: 'absolute', left: 0, right: 0, bottom: 14, alignItems: 'center' },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.28)',
  },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  errorText: { color: 'rgba(255,255,255,0.7)', fontSize: 13, marginTop: 8 },
});
