import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import Caption from './Caption';
import ImageItem from './ImageItem';
import VideoPlayer from './VideoPlayer';
import { ALBUM_CAPTION_BOTTOM, CAPTION_BOTTOM } from './layout';
import { useSaving } from '../../data/network';
import { OVER, RADIUS } from '../../ui/tokens';

function VideoThumbnail({ asset, contentFit, opacity = 1, pointerEvents = 'auto' }) {
  // Never hand a remote video file to <Image>: it would download the whole clip.
  const thumbUri =
    asset.source === 'cloud' ? asset.posterUri : asset.posterUri || asset.thumbUri || asset.uri;
  return (
    <Animated.View pointerEvents={pointerEvents} style={[styles.thumbnail, { opacity }]}>
      {thumbUri && (
        <Animated.Image
          source={{ uri: thumbUri }}
          style={styles.fill}
          resizeMode={contentFit === 'cover' ? 'cover' : 'contain'}
        />
      )}
    </Animated.View>
  );
}

/** Satu halaman feed: media (video, gambar, atau hanya posternya) dan keterangannya. */
export default function VideoItem({
  asset,
  isActive,
  isCurrent,
  isVisible,
  feedHeight,
  defaultFit,
  onDoubleTapLike,
  playbackSpeed,
  focusMode,
  onToggleFocus,
  playlist,
  onSlideChange,
  onZoomLock,
  onSeekLock,
  onCalm,
  onScrubbing,
  onPanel,
}) {
  const [isPlayerReady, setIsPlayerReady] = useState(false);
  // { target } selama seek (garis bawah atau geser di video).
  const [scrub, setScrub] = useState(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [captionHeight, setCaptionHeight] = useState(0);
  const saving = useSaving();
  const isImage = asset.kind === 'image';
  const posterOpacity = useRef(new Animated.Value(1)).current;
  const captionBottom = asset.images?.length > 1 ? ALBUM_CAPTION_BOTTOM : CAPTION_BOTTOM;
  const showCaption = !focusMode && !scrub;

  const scrubbing = !!scrub;
  useEffect(() => {
    if (!scrubbing) return undefined;
    onScrubbing?.(true);
    return () => onScrubbing?.(false);
  }, [scrubbing, onScrubbing]);

  useEffect(() => {
    if (!isActive) {
      setScrub(null);
      setPanelOpen(false);
      setIsPlayerReady(false);
    }
  }, [isActive]);

  const expanded = panelOpen && showCaption && isActive;
  useEffect(() => {
    if (!expanded) return undefined;
    onPanel?.(true);
    return () => onPanel?.(false);
  }, [expanded, onPanel]);

  useEffect(() => {
    if (isPlayerReady) {
      // Hardware is ready — Melt the thumbnail away as the video emerges
      Animated.timing(posterOpacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start();
    } else {
      posterOpacity.setValue(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlayerReady]); // posterOpacity is a stable Animated ref

  const onReady = useCallback(() => setIsPlayerReady(true), []);

  let media;
  if (!isVisible) {
    media = (
      <View style={styles.placeholder}>
        <View style={styles.skeleton} />
      </View>
    );
  } else if (isImage) {
    // Hemat data: halaman berikutnya hanya poster (GIF tidak ikut diunduh).
    media =
      saving && !isCurrent ? (
        <VideoThumbnail asset={asset} contentFit={defaultFit} />
      ) : (
        <ImageItem
          asset={asset}
          defaultFit={defaultFit}
          onDoubleTapLike={onDoubleTapLike}
          onToggleFocus={onToggleFocus}
          isActive={isActive}
          onSlideChange={onSlideChange}
          onZoomLock={onZoomLock}
        />
      );
  } else if (isActive) {
    // We ONLY mount the player if 'isActive' is true: exactly ONE decoder at any time.
    media = (
      <View style={styles.fill}>
        {/* The Thumbnail base layer */}
        <VideoThumbnail
          asset={asset}
          contentFit={defaultFit}
          opacity={posterOpacity}
          pointerEvents="none"
        />
        {/* The Player layer */}
        <VideoPlayer
          asset={asset}
          isActive={isActive}
          feedHeight={feedHeight}
          defaultFit={defaultFit}
          onDoubleTapLike={onDoubleTapLike}
          onReady={onReady}
          playbackSpeed={playbackSpeed}
          focusMode={focusMode}
          onToggleFocus={onToggleFocus}
          playlist={playlist}
          onZoomLock={onZoomLock}
          onSeekLock={onSeekLock}
          onCalm={onCalm}
          scrub={scrub}
          setScrub={setScrub}
          captionTop={focusMode ? null : feedHeight - captionBottom - captionHeight}
          panelOpen={expanded}
        />
      </View>
    );
  } else {
    media = <VideoThumbnail asset={asset} contentFit={defaultFit} />;
  }

  return (
    <View style={[styles.page, { height: feedHeight }]}>
      {media}
      {showCaption && (
        <Caption
          asset={asset}
          playlist={playlist}
          pageHeight={feedHeight}
          bottom={captionBottom}
          expanded={expanded}
          onExpand={setPanelOpen}
          onHeight={setCaptionHeight}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', backgroundColor: OVER.black },
  fill: { width: '100%', height: '100%' },
  thumbnail: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: OVER.black,
    zIndex: 1,
  },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  skeleton: { width: '90%', height: '60%', borderRadius: RADIUS.l, backgroundColor: OVER.hair },
});
