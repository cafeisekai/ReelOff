import * as Haptics from 'expo-haptics';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  PanResponder,
  Pressable,
  StatusBar,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';

import FullscreenControls from './FullscreenControls';
import { useHeartBurst } from './HeartBurst';
import SeekBar, { SeekClock } from './SeekBar';
import ZoomableView from './ZoomableView';
import { chipTop } from './feedMath';
import { CHIP_HEIGHT, FIT_TOGGLE, RAIL_HEIGHT, RAIL_WIDTH, SHADOW, railBottom } from './layout';
import { useVideoGestures } from './useVideoGestures';
import { playlistCount } from '../../data/items';
import { prepareStream } from '../../data/network';
import Icon from '../../ui/Icon';
import Spinner from '../../ui/Spinner';
import Txt from '../../ui/Txt';
import { ToastHost } from '../../ui/toast';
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

const CONTROLS_HIDE_MS = 3000;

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
  // Geser di bilah layar penuh.
  const [isSeeking, setIsSeeking] = useState(false);
  // Fullscreen is our own: the screen is rotated to landscape and the same
  // player is shown in a Modal, so every gesture (swipe seek, tap, double tap,
  // long press, seek bar) keeps working. The platform's native fullscreen is a
  // separate window that our gesture layer cannot receive touches from.
  const [isFullscreen, setIsFullscreen] = useState(false);
  const isFullscreenRef = useRef(false);
  // In fullscreen the exit button and the control panel fade out after a few seconds
  // and come back whenever the screen is touched, so they never sit on top of the video.
  const [controlsVisible, setControlsVisible] = useState(true);
  const controlsOpacity = useRef(new Animated.Value(1)).current;
  const controlsTimer = useRef(null);
  const { width: windowWidth } = useWindowDimensions();
  // Real pixel size: from the media metadata when we have it, otherwise filled
  // in from the decoder once the video track is known.
  const [videoSize, setVideoSize] = useState(
    asset.width > 0 && asset.height > 0 ? { width: asset.width, height: asset.height } : null
  );
  const videoOpacity = useRef(new Animated.Value(0)).current;
  const progressInterval = useRef(null);
  const resumeAfterSeek = useRef(false);

  // A part of a split video does not loop: when it ends the next part follows (see
  // `handleEnded`). Everything else loops as before.
  const isPart = !!playlist?.autoNext && asset.partNo != null;
  const endedRef = useRef(null);

  // Video ReelOFF alamatnya tetap, jadi bagian yang sudah termuat disimpan di HP.
  const videoSource = asset.source === 'cloud' ? { uri: asset.uri, useCaching: true } : asset.uri;

  // useState: sekali saja, sebelum pemutar memuat alamatnya.
  const [stream] = useState(() => (isRemote ? prepareStream() : null));
  const player = useVideoPlayer(videoSource, (p) => {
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
      onCalm?.(calm);
    };
    check();
    const timer = setInterval(check, 1000);
    return () => clearInterval(timer);
  }, [isRemote, isActive, player, stream, onCalm]);

  const [burstHeart, heart] = useHeartBurst();

  // Progress tracking
  useEffect(() => {
    if (isActive && !isPausedByUser) {
      progressInterval.current = setInterval(() => {
        if (player && !isSeeking) {
          setCurrentTime(player.currentTime || 0);
        }
      }, 100);
      return () => {
        if (progressInterval.current) clearInterval(progressInterval.current);
      };
    }
    return undefined;
  }, [isActive, isPausedByUser, player, isSeeking]);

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

  // Bilah seek di layar penuh (perilaku 2.0: posisi langsung mengikuti jari).
  const progressBarRef = useRef(null);
  const seekToPosition = useCallback(
    (pageX) => {
      const total = latest.current.duration;
      if (total <= 0) return;
      progressBarRef.current?.measure((x, y, w, h, px) => {
        if (!w) return;
        const relativeX = Math.max(0, Math.min(pageX - px, w));
        const seekTime = (relativeX / w) * total;
        player.currentTime = seekTime;
        setCurrentTime(seekTime);
      });
    },
    [player]
  );

  const progressPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        setIsSeeking(true);
        resumeAfterSeek.current = player.playing;
        if (player.playing) player.pause();
        seekToPosition(e.nativeEvent.pageX);
      },
      onPanResponderMove: (e) => {
        seekToPosition(e.nativeEvent.pageX);
      },
      onPanResponderRelease: (e) => {
        seekToPosition(e.nativeEvent.pageX);
        setIsSeeking(false);
        if (resumeAfterSeek.current) player.play();
      },
      onPanResponderTerminate: () => {
        setIsSeeking(false);
        if (resumeAfterSeek.current) player.play();
      },
    })
  ).current;

  const showControls = useCallback(() => {
    setControlsVisible(true);
    if (controlsTimer.current) clearTimeout(controlsTimer.current);
    controlsTimer.current = setTimeout(() => setControlsVisible(false), CONTROLS_HIDE_MS);
  }, []);

  // Fullscreen controls stay up while paused or scrubbing, and fade out after a few
  // idle seconds while playing.
  const fsShown = controlsVisible || isPausedByUser;
  useEffect(() => {
    Animated.timing(controlsOpacity, {
      toValue: fsShown ? 1 : 0,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [fsShown, controlsOpacity]);

  useEffect(() => {
    if (!isFullscreen) {
      if (controlsTimer.current) clearTimeout(controlsTimer.current);
      return;
    }
    if (isSeeking) {
      // Never fade the panel away under the finger while scrubbing.
      if (controlsTimer.current) clearTimeout(controlsTimer.current);
      setControlsVisible(true);
    } else {
      showControls();
    }
  }, [isFullscreen, isSeeking, showControls]);

  useEffect(() => () => controlsTimer.current && clearTimeout(controlsTimer.current), []);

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
    isFullscreenRef.current = false;
    setIsFullscreen(false);
    StatusBar.setHidden(false);
    try {
      await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
    } catch (e) {
      console.warn('Could not rotate back to portrait:', e);
    }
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

  const togglePlayback = () => {
    Haptics.selectionAsync();
    if (player.playing) {
      player.pause();
      setIsPausedByUser(true);
    } else {
      player.play();
      setIsPausedByUser(false);
    }
    showControls();
  };

  const skipBy = (seconds) => {
    Haptics.selectionAsync();
    const total = latest.current.duration;
    const next = Math.max(
      0,
      Math.min((player.currentTime || 0) + seconds, Math.max(0, total - 0.1))
    );
    player.currentTime = next;
    setCurrentTime(next);
    showControls();
  };

  const toggleFit = (e) => {
    e.stopPropagation();
    setContentFit((prev) => (prev === 'cover' ? 'contain' : 'cover'));
  };

  const fullscreenChip =
    isActive && !focusMode && !isFullscreen && !scrub && !panelOpen && contentFit === 'contain'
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

  const body = (
    <View style={[styles.fill, isFullscreen && styles.fullscreen]}>
      {/* Pinch to zoom the picture (the buttons, caption and seek bar stay where they are). */}
      <ZoomableView
        style={StyleSheet.absoluteFill}
        resetKey={isActive}
        onLockChange={onZoomLock}
        natural={{ w: asset.width, h: asset.height }}>
        <Animated.View style={[styles.video, { opacity: videoOpacity }]}>
          <VideoView
            style={styles.video}
            player={player}
            showsControls={false}
            nativeControls={false}
            // Fullscreen always shows the whole picture (no cropping).
            contentFit={isFullscreen ? 'contain' : contentFit}
            fullscreenOptions={{ enable: false }}
          />
        </Animated.View>

        {/* Full-screen gestures: swipe left/right = seek, tap = pause, double tap = like,
          hold = focus mode (hide/show buttons). They all keep working in focus mode. */}
        <View
          style={StyleSheet.absoluteFill}
          onTouchStart={isFullscreen ? showControls : undefined}
          {...swipeHandlers}>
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
                {!isFullscreen && (
                  <Pressable
                    accessibilityLabel="Ganti rasio"
                    style={[
                      styles.fitToggle,
                      { bottom: railBottom(hasBox) + RAIL_HEIGHT + SPACE.m },
                    ]}
                    hitSlop={8}
                    onPress={toggleFit}>
                    <Icon name="proportions" size={22} color={OVER.white} />
                  </Pressable>
                )}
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

      {!isFullscreen && (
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
      )}

      {isFullscreen && (
        <FullscreenControls
          opacity={controlsOpacity}
          shown={fsShown}
          hideButtons={focusMode}
          onExit={exitFullscreen}
          onTouch={showControls}
          onSkip={skipBy}
          onTogglePlay={togglePlayback}
          paused={isPausedByUser}
          currentTime={currentTime}
          duration={duration}
          isSeeking={isSeeking}
          barRef={progressBarRef}
          barHandlers={progressPanResponder.panHandlers}
        />
      )}

      {scrub && (
        <SeekClock
          target={scrub.target}
          duration={duration}
          style={isFullscreen ? styles.clockMiddle : styles.clockBottom}
        />
      )}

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

      {heart}
    </View>
  );

  // Fullscreen moves the whole player UI into a Modal; the feed slot stays black.
  if (isFullscreen) {
    return (
      <>
        <View style={styles.placeholder} />
        <Modal
          visible
          animationType="none"
          transparent={false}
          statusBarTranslucent
          navigationBarTranslucent
          supportedOrientations={['landscape', 'landscape-left', 'landscape-right']}
          onRequestClose={exitFullscreen}>
          {body}
          <ToastHost />
        </Modal>
      </>
    );
  }
  return body;
}

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  fullscreen: { flex: 1, backgroundColor: OVER.black },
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
  clockMiddle: { top: '42%' },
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
