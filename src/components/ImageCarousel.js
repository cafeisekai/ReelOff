import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import ZoomableView from './ZoomableView';

const MAX_DOTS = 7;
// Albums with more pictures than this get a scrubber instead of dots (dots stop being useful).
const SCRUBBER_FROM = 9;
const clampTo = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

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

/**
 * Seek bar for long albums, like the one of a video: touch and drag along it to move through
 * the pictures, with a bubble that shows a small preview and "97 / 100"; the album jumps
 * there when you let go. It stays slim and glass-like until touched.
 */
function AlbumScrubber({ images, index, onSeek }) {
  const count = images.length;
  const [drag, setDrag] = useState(null); // the picture being scrubbed to, or null
  const trackWidth = useRef(1);
  const startX = useRef(0);
  const countRef = useRef(count);
  countRef.current = count;
  const seekRef = useRef(onSeek);
  seekRef.current = onSeek;

  const toIndex = (x) => {
    const fraction = clampTo(x / Math.max(1, trackWidth.current), 0, 1);
    return Math.round(fraction * (countRef.current - 1));
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        startX.current = e.nativeEvent.locationX;
        setDrag(toIndex(startX.current));
      },
      onPanResponderMove: (_, g) => setDrag(toIndex(startX.current + g.dx)),
      onPanResponderRelease: (_, g) => {
        const target = toIndex(startX.current + g.dx);
        setDrag(null);
        seekRef.current(target);
      },
      onPanResponderTerminate: () => setDrag(null),
    })
  ).current;

  const shown = drag ?? index;
  const fraction = count > 1 ? shown / (count - 1) : 0;
  const preview = drag !== null ? images[drag] : null;
  const active = drag !== null;

  return (
    <View style={styles.scrubWrap} pointerEvents="box-none">
      {preview && (
        <View style={styles.bubble} pointerEvents="none">
          <Image
            source={{ uri: preview.thumbUri || preview.posterUri || preview.uri }}
            style={styles.bubbleImage}
            resizeMode="cover"
          />
          <Text style={styles.bubbleText}>
            {drag + 1} / {count}
          </Text>
        </View>
      )}
      <View style={styles.scrubPill}>
        <Text style={styles.scrubCount}>
          {shown + 1}/{count}
        </Text>
        <View
          style={styles.scrubHit}
          onLayout={(e) => {
            trackWidth.current = e.nativeEvent.layout.width;
          }}
          {...pan.panHandlers}>
          <View style={[styles.scrubTrack, active && styles.scrubTrackActive]} pointerEvents="none">
            <View style={[styles.scrubFill, { width: `${fraction * 100}%` }]} />
            <View
              style={[
                styles.scrubThumb,
                active && styles.scrubThumbActive,
                { left: `${fraction * 100}%` },
              ]}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

function Page({ image, width, height, contentFit, onPress, onLongPress, onLockChange, selected }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <View style={{ width, height }}>
      <ZoomableView
        resetKey={selected}
        onLockChange={onLockChange}
        natural={{ w: image.width, h: image.height }}>
        <Pressable
          style={StyleSheet.absoluteFill}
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
      </ZoomableView>
    </View>
  );
}

/**
 * Swipe sideways through the images of one post. The taps (like, fit toggle, focus mode)
 * are handled by the caller through `onPress` / `onLongPress`, which receive the event.
 */
export default function ImageCarousel({
  images,
  contentFit,
  onPress,
  onLongPress,
  onIndexChange,
  onLockChange,
}) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [index, setIndex] = useState(0);
  const [locked, setLocked] = useState(false); // a pinch or a zoomed picture: no paging
  const listRef = useRef(null);

  const handleLock = (value) => {
    setLocked(value);
    onLockChange?.(value);
  };
  const goTo = (i) => {
    listRef.current?.scrollToIndex({ index: i, animated: false });
    setIndex(i);
    onIndexChange?.(i);
  };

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
          scrollEnabled={!locked}
          disableIntervalMomentum
          showsHorizontalScrollIndicator={false}
          keyExtractor={(im) => im.id}
          getItemLayout={(_, i) => ({ length: size.w, offset: size.w * i, index: i })}
          initialNumToRender={1}
          windowSize={3}
          maxToRenderPerBatch={2}
          onMomentumScrollEnd={(e) => {
            const i = Math.round(e.nativeEvent.contentOffset.x / size.w);
            setIndex(i);
            onIndexChange?.(i);
          }}
          extraData={index}
          renderItem={({ item, index: at }) => (
            <Page
              image={item}
              width={size.w}
              height={size.h}
              contentFit={contentFit}
              onPress={onPress}
              onLongPress={onLongPress}
              onLockChange={handleLock}
              selected={at === index}
            />
          )}
        />
      )}
      {images.length >= SCRUBBER_FROM ? (
        <AlbumScrubber images={images} index={index} onSeek={goTo} />
      ) : (
        <PageDots count={images.length} index={index} />
      )}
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
  scrubWrap: { position: 'absolute', left: 0, right: 0, bottom: 4, alignItems: 'center' },
  scrubPill: {
    width: '74%',
    maxWidth: 340,
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 12,
    paddingRight: 8,
    borderRadius: 17,
    backgroundColor: 'rgba(30,30,30,0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  scrubCount: {
    minWidth: 44,
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  scrubHit: { flex: 1, height: 34, justifyContent: 'center' },
  scrubTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.28)',
    justifyContent: 'center',
  },
  scrubTrackActive: { height: 6, borderRadius: 3 },
  scrubFill: { height: '100%', borderRadius: 3, backgroundColor: '#fff' },
  scrubThumb: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    marginLeft: -6,
    backgroundColor: '#fff',
  },
  scrubThumbActive: { width: 18, height: 18, borderRadius: 9, marginLeft: -9 },
  bubble: {
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
    padding: 6,
    borderRadius: 14,
    backgroundColor: 'rgba(30,30,30,0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  bubbleImage: { width: 96, height: 96, borderRadius: 10, backgroundColor: '#222' },
  bubbleText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  errorText: { color: 'rgba(255,255,255,0.7)', fontSize: 13, marginTop: 8 },
});
