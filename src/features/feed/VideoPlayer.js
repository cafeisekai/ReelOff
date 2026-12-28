import * as Haptics from 'expo-haptics';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  StatusBar,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';

import Fullscreen from './Fullscreen';
import { useHeartBurst } from './HeartBurst';
import SeekBar, { SeekClock } from './SeekBar';
import ZoomableView from './ZoomableView';
import { chipTop } from './feedMath';
import { neighbours } from './fullscreenMath';
import { handOver, takeOver } from './handover';
import { CHIP_HEIGHT, FIT_TOGGLE, RAIL_HEIGHT, RAIL_WIDTH, SHADOW, railBottom } from './layout';
import { useVideoGestures } from './useVideoGestures';
import { getActiveMedia, setActiveMedia } from '../../data/activeMedia';
import { playlistCount } from '../../data/items';
import { prepareStream } from '../../data/network';
import Icon from '../../ui/Icon';
import Spinner from '../../ui/Spinner';
import Txt from '../../ui/Txt';
import { OVER, RADIUS, SPACE } from '../../ui/tokens';

// Pause indicator: a frosted circle with a rounded play glyph that pops in.
function PlayBadge() {
  const scale = useRef(new Animated.Value(0.6)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, friction: 6, tension: 120, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 140, useNativeDriver: true }),
    ]).start();
  }, [scale, opacity]);

  return (
    <Animated.View style={[styles.playBadge, { opacity, transform: [{ scale }] }]}>
      <Icon name="play-isi" size={40} color={OVER.white} style={styles.playBadgeGlyph} />
    </Animated.View>
  );
}

const NONE = [];

// Video ReelOFF alamatnya tetap, jadi bagian yang sudah termuat disimpan di HP.
const sourceOf = (item) =>
  item.source === 'cloud' ? { uri: item.uri, useCaching: true } : item.uri;

/** Satu-satunya pemutar yang terpasang: video yang sedang tampil. */
export default function VideoPlayer({
  asset,
  isActive,
  feedHeight,
  defaultFit,
  onDoubleTapLike,
  onReady,
  playbackSpeed,
  focusMode,
  onToggleFocus,
  playlist,
  onZoomLock,
  onSeekLock,
  onCalm,
  scrub,
  setScrub,
  captionTop,
  panelOpen,
}) {
  const isRemote = asset.source === 'cloud';
  // Layar penuh: part daftar putar bisa berganti tanpa menutup layar penuh. `shown` = yang diputar.
  const [part, setPart] = useState(null);
  const [parts, setParts] = useState(NONE);
  const shown = part || asset;
  const [contentFit, setContentFit] = useState(defaultFit);
  // Rasio di Pengaturan berubah (atau baru selesai dibaca): item yang sudah tampil ikut berubah.
  useEffect(() => {
    setContentFit(defaultFit);
  }, [defaultFit]);
  const [isBuffering, setIsBuffering] = useState(isRemote);
  const [playError, setPlayError] = useState(false);
  const [isPausedByUser, setIsPausedByUser] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isFastForwarding, setIsFastForwarding] = useState(false);
  // Fullscreen is our own: the screen is rotated to landscape and the same player is shown in a
  // Modal (Fullscreen.js). The platform's native fullscreen is a separate window that our
  // gesture layer cannot receive touches from.
  const [isFullscreen, setIsFullscreen] = useState(false);
  const isFullscreenRef = useRef(false);
  const fullscreenEnded = useRef(null);
  const { width: windowWidth } = useWindowDimensions();
  // Real pixel size: from the media metadata when we have it, otherwise filled
  // in from the decoder once the video track is known.
  const [videoSize, setVideoSize] = useState(
    asset.width > 0 && asset.height > 0 ? { width: asset.width, height: asset.height } : null
  );
  const videoOpacity = useRef(new Animated.Value(0)).current;
  const progressInterval = useRef(null);
  const [startAt] = useState(() => takeOver(asset.id));
  const pendingStart = useRef(startAt);

  // A part of a split video does not loop: when it ends the next part follows (see
  // `handleEnded`). Everything else loops as before.
  const isPart = !!playlist?.autoNext && asset.partNo != null;
  const endedRef = useRef(null);

  // useState: sekali saja, sebelum pemutar memuat alamatnya.
  const [stream] = useState(() => (isRemote ? prepareStream() : null));
  const player = useVideoPlayer(sourceOf(asset), (p) => {
    p.loop = !isPart;
    p.play();

    // Turbo Buffer: Minimize start-up latency for raw files. Remote streams
    // need a deeper buffer so playback doesn't stutter on mobile data.
    p.bufferOptions = isRemote
      ? {
          preferredForwardBufferDuration: stream.bufferSeconds,
          minBufferForPlayback: 1,
          // Video berkualitas sangat tinggi dibatasi ukurannya, supaya memori HP aman.
          maxBufferBytes: stream.bufferMb * 1024 * 1024,
          prioritizeTimeOverSizeThreshold: false,
        }
      : {
          preferredForwardBufferDuration: 1, // Look ahead only 1s
          minBufferForPlayback: 0.5, // Start after only 0.5s of data
          prioritizeTimeOverSizeThreshold: true, // Prioritize start speed
        };

    // Add listener to detect when hardware decoder is 100% ready to render
    const subscription = p.addListener('statusChange', (payload) => {
      if (payload.status === 'loading') setIsBuffering(true);
      if (payload.status === 'error') {
        setIsBuffering(false);
        setPlayError(true);
      }
      if (payload.status === 'readyToPlay') {
        setIsBuffering(false);
        if (pendingStart.current > 0) {
          p.currentTime = pendingStart.current;
          pendingStart.current = 0;
        }
        // DISSOLVE IN: Fade the video layer in over the thumbnail for instant feel
        Animated.timing(videoOpacity, {
          toValue: 1,
          duration: 150, // Ultra-fast snap
          useNativeDriver: true,
        }).start();
        onReady?.();
      }
      if (payload.status === 'readyToPlay' || payload.status === 'playing') {
        setDuration(p.duration || 0);
      }
    });

    const endSub = p.addListener('playToEnd', () => endedRef.current?.());

    // Dimensions fallback for assets that carry no width/height metadata.
    const trackSub = p.addListener('videoTrackChange', ({ videoTrack }) => {
      const size = videoTrack?.size;
      if (size?.width > 0 && size?.height > 0) {
        setVideoSize((prev) => prev ?? { width: size.width, height: size.height });
      }
    });

    return () => {
      subscription.remove();
      trackSub.remove();
      endSub.remove();
    };
  });

  // End of a part: play the next one, or start this one over when it is the last part
  // (or the next one cannot be found).
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const handleEnded = async () => {
    if (fullscreenEnded.current) return fullscreenEnded.current();
    const restart = () => {
      player.currentTime = 0;
      player.play();
    };
    if (!isPart) return restart();
    const next = await playlist.findNext(asset);
    if (!isActiveRef.current) return undefined; // the user already swiped away
    if (next) return playlist.playPart(asset, next);
    return restart();
  };
  endedRef.current = handleEnded;

  // Di layar penuh, yang berikutnya adalah part daftar putar, bukan media berikutnya di feed.
  const upNext = useMemo(() => {
    const { index } = neighbours(parts, shown.id);
    return index >= 0 ? parts.slice(index + 1, index + 4) : undefined;
  }, [parts, shown.id]);

  // Cadangan di depan sudah cukup? Setelah itu video berikutnya disiapkan (VideoFeed). Dua batas
  // berbeda, supaya tidak bolak-balik.
  const calmRef = useRef(null);
  useEffect(() => {
    if (!isRemote || !isActive) return undefined;
    calmRef.current = null;
    const check = () => {
      const total = player.duration || 0;
      const end = player.bufferedPosition ?? 0;
      const ahead = end - (player.currentTime || 0);
      const complete = total > 0 && end >= total - 0.5;
      const calm =
        complete || ahead >= (calmRef.current ? stream.calmSeconds / 2 : stream.calmSeconds);
      if (calm === calmRef.current) return;
      calmRef.current = calm;
      onCalm?.(calm, upNext);
    };
    check();
    const timer = setInterval(check, 1000);
    return () => clearInterval(timer);
  }, [isRemote, isActive, player, stream, onCalm, upNext]);

  const [burstHeart, heart] = useHeartBurst();

  // Progress tracking
  useEffect(() => {
    if (isActive && !isPausedByUser) {
      progressInterval.current = setInterval(() => {
        if (player) {
          setCurrentTime(player.currentTime || 0);
        }
      }, 100);
      return () => {
        if (progressInterval.current) clearInterval(progressInterval.current);
      };
    }
    return undefined;
  }, [isActive, isPausedByUser, player]);

  // PanResponders are created once, so they must read the latest values through
  // a ref instead of closing over the first render's (stale) state.
  const latest = useRef({ duration: 0 });
  latest.current.duration = duration;

  const { pressHandlers, swipeHandlers } = useVideoGestures({
    player,
    duration,
    windowWidth,
    playbackSpeed,
    latest,
    setCurrentTime,
    setIsPausedByUser,
    setIsFastForwarding,
    setScrub,
    onToggleFocus,
    onDoubleTapLike,
    burstHeart,
  });

  // Daftar putar untuk layar penuh. Yang bukan video dilewati.
  const playlistRef = useRef(playlist);
  playlistRef.current = playlist;
  useEffect(() => {
    const list = playlistRef.current;
    if (!isFullscreen || !(list?.autoNext || playlistCount(asset) > 1)) return undefined;
    let alive = true;
    list
      .fetchParts(asset)
      .then((all) => {
        const videos = all.filter((p) => p.kind === 'video');
        if (alive && videos.length > 1) setParts(videos);
      })
      .catch(() => {});
    return () => {
      alive = false;
      setParts(NONE);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFullscreen, asset.id]);

  // Yang habis diputar ditangani layar penuh atau handleEnded, bukan pengulangan bawaan pemutar.
  useEffect(() => {
    player.loop = !isPart && !isFullscreen;
  }, [player, isPart, isFullscreen]);

  const playPart = (next) => {
    if (next.id === shown.id) return;
    setPart(next.id === asset.id ? null : next);
    setCurrentTime(0);
    setDuration(0);
    setPlayError(false);
    setIsBuffering(isRemote);
    setIsPausedByUser(false);
    if (isRemote) prepareStream();
    player
      .replaceAsync(sourceOf(next))
      .then(() => player.play())
      .catch(() => setPlayError(true));
  };

  // Riwayat tontonan mencatat part yang benar-benar diputar.
  useEffect(() => {
    if (!part) return undefined;
    const before = getActiveMedia();
    setActiveMedia(part);
    return () => {
      if (getActiveMedia() === part) setActiveMedia(before);
    };
  }, [part]);

  const enterFullscreen = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    isFullscreenRef.current = true;
    // Hide the status bar BEFORE the Modal opens: on Android a Modal copies the
    // activity's system-bar state only at the moment it is shown, so hiding it
    // afterwards (from an effect) leaves the clock and battery on top of the video.
    StatusBar.setHidden(true);
    try {
      await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
    } catch (e) {
      console.warn('Could not rotate to landscape:', e);
    }
    // Let the rotation and the hidden status bar settle before the Modal reads them.
    await new Promise((resolve) => setTimeout(resolve, 150));
    setIsFullscreen(true);
    setIsPausedByUser(false);
    if (player && !player.playing) player.play();
  };

  const exitFullscreen = async () => {
    const at = player.currentTime || 0;
    isFullscreenRef.current = false;
    setIsFullscreen(false);
    StatusBar.setHidden(false);
    try {
      await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
    } catch (e) {
      console.warn('Could not rotate back to portrait:', e);
    }
    if (!part) return;
    // Ditutup di part lain: feed menyusul ke part itu, dan videonya lanjut dari posisi terakhir.
    handOver(part.id, at);
    player.pause();
    if (playlist.onOpen) playlist.onOpen(part);
    else playlist.playPart(asset, part, false);
  };

  // Never leave the phone stuck in landscape if this item goes away mid-fullscreen.
  useEffect(() => {
    return () => {
      if (isFullscreenRef.current) {
        StatusBar.setHidden(false);
        ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
      }
    };
  }, []);

  const toggleFit = (e) => {
    e.stopPropagation();
    setContentFit((prev) => (prev === 'cover' ? 'contain' : 'cover'));
  };

  const fullscreenChip =
    isActive && !focusMode && !scrub && !panelOpen && contentFit === 'contain'
      ? chipTop({
          pageW: windowWidth,
          pageH: feedHeight,
          videoW: videoSize?.width,
          videoH: videoSize?.height,
          captionTop,
          chipHeight: CHIP_HEIGHT,
        })
      : null;
  const hasBox = !!playlist && playlistCount(asset) > 1;

  const picture = (fit) => (
    <Animated.View style={[styles.video, { opacity: videoOpacity }]}>
      <VideoView
        style={styles.video}
        player={player}
        showsControls={false}
        nativeControls={false}
        contentFit={fit}
        fullscreenOptions={{ enable: false }}
      />
    </Animated.View>
  );

  const status = (
    <>
      {isRemote && isBuffering && !playError && (
        <View style={styles.center} pointerEvents="none">
          <Spinner size={36} color={OVER.dim} />
        </View>
      )}

      {playError && (
        <View style={styles.center} pointerEvents="none">
          <Icon name="cloud-off" size={42} color={OVER.dim} />
          <Txt kind="caption" color={OVER.dim} style={styles.errorText}>
            {isRemote
              ? 'Video gagal diputar.\nPeriksa internet, lalu segarkan.'
              : 'Video gagal diputar.\nFile mungkin sudah dipindah atau dihapus.'}
          </Txt>
        </View>
      )}
    </>
  );

  // Fullscreen moves the picture into a Modal; the feed slot stays black.
  if (isFullscreen) {
    return (
      <>
        <View style={styles.placeholder} />
        <Fullscreen
          player={player}
          item={shown}
          parts={parts}
          duration={duration}
          currentTime={currentTime}
          setCurrentTime={setCurrentTime}
          paused={isPausedByUser}
          setPaused={setIsPausedByUser}
          fast={playbackSpeed}
          getParts={playlist?.fetchParts}
          renderPicture={picture}
          onPart={playPart}
          onExit={exitFullscreen}
          endedRef={fullscreenEnded}>
          {status}
        </Fullscreen>
      </>
    );
  }

  return (
    <View style={styles.fill}>
      {/* Pinch to zoom the picture (the buttons, caption and seek bar stay where they are). */}
      <ZoomableView
        style={StyleSheet.absoluteFill}
        resetKey={isActive}
        onLockChange={onZoomLock}
        natural={{ w: asset.width, h: asset.height }}>
        {picture(contentFit)}

        {/* Full-screen gestures: swipe left/right = seek, tap = pause, double tap = like,
          hold = focus mode (hide/show buttons). They all keep working in focus mode. */}
        <View style={StyleSheet.absoluteFill} {...swipeHandlers}>
          <Pressable testID="video" style={StyleSheet.absoluteFill} {...pressHandlers}>
            {isFastForwarding && (
              <View style={styles.fastForward} pointerEvents="none">
                <Txt kind="title" color={OVER.white}>
                  {playbackSpeed}x &gt;&gt;
                </Txt>
              </View>
            )}
            {isPausedByUser && isActive && !focusMode && !scrub && (
              <View style={styles.pauseOverlay}>
                <PlayBadge />
                <Pressable
                  accessibilityLabel="Ganti rasio"
                  style={[styles.fitToggle, { bottom: railBottom(hasBox) + RAIL_HEIGHT + SPACE.m }]}
                  hitSlop={8}
                  onPress={toggleFit}>
                  <Icon name="proportions" size={22} color={OVER.white} />
                </Pressable>
              </View>
            )}
          </Pressable>
        </View>
      </ZoomableView>

      {fullscreenChip != null && (
        <View style={[styles.chipRow, { top: fullscreenChip }]} pointerEvents="box-none">
          <Pressable
            accessibilityRole="button"
            style={styles.chip}
            hitSlop={6}
            onPress={enterFullscreen}>
            <Icon name="maximize" size={18} color={OVER.white} />
            <Txt kind="caption" weight={600} color={OVER.white}>
              Layar penuh
            </Txt>
          </Pressable>
        </View>
      )}

      <SeekBar
        player={player}
        duration={duration}
        currentTime={currentTime}
        scrub={scrub}
        setScrub={(value) => {
          if (!value) setCurrentTime(player.currentTime || 0);
          setScrub(value);
        }}
        onLockChange={onSeekLock}
      />

      {scrub && <SeekClock target={scrub.target} duration={duration} style={styles.clockBottom} />}

      {status}

      {heart}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  placeholder: { ...StyleSheet.absoluteFillObject, backgroundColor: OVER.black },
  video: { width: '100%', height: '100%' },
  center: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 150,
  },
  errorText: { textAlign: 'center', marginTop: SPACE.m, paddingHorizontal: 40 },
  pauseOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBadge: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: OVER.scrim,
    borderWidth: 1.5,
    borderColor: OVER.faint,
  },
  // The play triangle looks off-centre in a circle unless nudged right.
  playBadgeGlyph: { marginLeft: 5 },
  fitToggle: {
    position: 'absolute',
    right: SPACE.xs + (RAIL_WIDTH - FIT_TOGGLE) / 2, // segaris dengan tombol kanan
    width: FIT_TOGGLE,
    height: FIT_TOGGLE,
    borderRadius: FIT_TOGGLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: OVER.chip,
    borderWidth: 1,
    borderColor: OVER.hair,
  },
  chipRow: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 130 },
  chip: {
    height: CHIP_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.s,
    paddingHorizontal: SPACE.l,
    borderRadius: RADIUS.pill,
    backgroundColor: OVER.chip,
  },
  clockBottom: { bottom: 40 },
  fastForward: {
    position: 'absolute',
    right: 30,
    top: '50%',
    marginTop: -20,
    backgroundColor: OVER.chip,
    paddingHorizontal: SPACE.l,
    paddingVertical: SPACE.m,
    borderRadius: RADIUS.m,
    ...SHADOW,
    zIndex: 250,
  },
});
