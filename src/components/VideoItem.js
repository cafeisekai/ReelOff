import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Pressable,
  Text,
  TouchableOpacity,
  Animated,
  PanResponder,
  Modal,
  StatusBar,
  useWindowDimensions,
  ActivityIndicator,
  Image,
} from 'react-native';

import ChannelPicker from './ChannelPicker';
import ImageCarousel from './ImageCarousel';
import ZoomableView from './ZoomableView';
import { MAIN_ONLY } from '../utils/discord';
import { clearFullscreenAction, setFullscreenAction } from '../utils/fullscreenBridge';
import { partLabel } from '../utils/playlist';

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
      <Ionicons name="play" size={40} color="#fff" style={styles.playBadgeGlyph} />
    </Animated.View>
  );
}

const CONTROLS_HIDE_MS = 3000;

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

function ActiveVideoItem({
  asset,
  isActive,
  defaultFit,
  isLiked,
  onDoubleTapLike,
  onReady,
  playbackSpeed,
  focusMode,
  onToggleFocus,
  onMediaError,
  playlist,
}) {
  const isRemote = asset.source === 'discord' || asset.source === 'pikpak';
  const [contentFit, setContentFit] = useState(defaultFit);
  const [isBuffering, setIsBuffering] = useState(isRemote);
  const [playError, setPlayError] = useState(null);
  const [isPausedByUser, setIsPausedByUser] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isFastForwarding, setIsFastForwarding] = useState(false);
  const [isSeeking, setIsSeeking] = useState(false);
  // Horizontal swipe-to-seek preview: { target, delta } while a swipe is in progress.
  const [swipeSeek, setSwipeSeek] = useState(null);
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
  const widthRef = useRef(windowWidth);
  widthRef.current = windowWidth;
  // Real pixel size: from the media metadata when we have it, otherwise filled
  // in from the decoder once the video track is known.
  const [videoSize, setVideoSize] = useState(
    asset.width > 0 && asset.height > 0 ? { width: asset.width, height: asset.height } : null
  );
  const isLandscapeVideo = !!videoSize && videoSize.width > videoSize.height;
  const videoOpacity = useRef(new Animated.Value(0)).current;
  const progressInterval = useRef(null);
  const fastForwardInterval = useRef(null);
  const longPressTimer = useRef(null);
  // Set when a hold already did something (toggled focus mode / fast-forwarded), so
  // the tap that Pressable still reports on release does not also pause the video.
  const suppressTap = useRef(false);
  const fastForwardStartedAt = useRef(0);
  const resumeAfterSeek = useRef(false);

  // A part of a split video does not loop: when it ends the next part follows (see
  // `handleEnded`). Everything else loops as before.
  const isPart = !!playlist?.autoNext && asset.partNo != null;
  const endedRef = useRef(null);

  const player = useVideoPlayer(asset.uri, (p) => {
    p.loop = !isPart;
    p.play();

    // Turbo Buffer: Minimize start-up latency for raw files. Streams from
    // Discord need a deeper buffer so playback doesn't stutter on mobile data.
    p.bufferOptions = isRemote
      ? {
          preferredForwardBufferDuration: 8,
          minBufferForPlayback: 1.5,
          prioritizeTimeOverSizeThreshold: true,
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
        setPlayError(payload.error?.message || 'Gagal memutar video');
        onMediaError?.();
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

  const [heartPos, setHeartPos] = useState({ x: 0, y: 0 });

  // Animated values for the double-tap heart burst
  const heartScale = useRef(new Animated.Value(0)).current;
  const heartOpacity = useRef(new Animated.Value(0)).current;
  const lastTap = useRef(null);
  const DOUBLE_TAP_DELAY = 300;
  const LONG_PRESS_DURATION = 400;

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
  }, [isActive, isPausedByUser, player, isSeeking]);

  useEffect(() => {
    return () => {
      if (longPressTimer.current) clearTimeout(longPressTimer.current);
      if (progressInterval.current) clearInterval(progressInterval.current);
      if (fastForwardInterval.current) clearInterval(fastForwardInterval.current);
    };
  }, []);

  // ============================================================
  // GESTURE: PressIn / PressOut for long press + fast forward
  // ============================================================
  const handlePressIn = (e) => {
    const { locationX } = e.nativeEvent;
    const isRightSide = locationX > windowWidth * 0.75;
    suppressTap.current = false;

    if (isRightSide && player.playing) {
      // RIGHT SIDE: hold to fast-forward
      setIsFastForwarding(true);
      fastForwardStartedAt.current = Date.now();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      fastForwardInterval.current = setInterval(() => {
        if (player && player.currentTime !== undefined) {
          const newTime = Math.min(player.currentTime + playbackSpeed * 0.5, duration);
          player.currentTime = newTime;
          setCurrentTime(newTime);
        }
      }, 100);
    } else {
      // LEFT/CENTER: hold = toggle focus mode (hide / show every button). The video
      // keeps playing; hold again anywhere on the left/centre to bring the buttons back.
      longPressTimer.current = setTimeout(() => {
        longPressTimer.current = null;
        suppressTap.current = true;
        onToggleFocus?.();
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }, LONG_PRESS_DURATION);
    }
  };

  const handlePressOut = () => {
    // Cancel a hold that was not long enough
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }

    // Release fast-forward. A real hold must not count as a tap; a quick tap on the
    // right edge still pauses.
    if (fastForwardInterval.current) {
      clearInterval(fastForwardInterval.current);
      fastForwardInterval.current = null;
      setIsFastForwarding(false);
      if (Date.now() - fastForwardStartedAt.current > 350) suppressTap.current = true;
    }
  };

  // ============================================================
  // PROGRESS BAR: Seekable via tap and drag (PanResponder)
  // ============================================================
  const progressBarRef = useRef(null);

  // PanResponders are created once, so they must read the latest values through
  // a ref instead of closing over the first render's (stale) state.
  const latest = useRef({ duration: 0 });
  latest.current.duration = duration;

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

  // ============================================================
  // GESTURE: horizontal swipe on the video = seek backward/forward.
  // Only claims the touch when the movement is clearly horizontal, so the
  // vertical feed scroll, taps, double-tap like and long-press keep working.
  // The seek is applied on release; while swiping a preview is shown.
  // ============================================================
  const swipeStart = useRef(0);
  const swipeTarget = useRef(0);

  const targetFor = (dx) => {
    const total = latest.current.duration;
    // A full-width swipe moves up to 90s (or the whole clip if it is shorter).
    const span = Math.max(Math.min(total, 90), 5);
    const raw = swipeStart.current + (dx / widthRef.current) * span;
    return Math.max(0, Math.min(raw, Math.max(0, total - 0.1)));
  };

  const swipeResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        latest.current.duration > 0 && Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        swipeStart.current = player.currentTime || 0;
        swipeTarget.current = swipeStart.current;
        // Cancel a pending long-press / fast-forward started by the same touch.
        if (longPressTimer.current) {
          clearTimeout(longPressTimer.current);
          longPressTimer.current = null;
        }
        Haptics.selectionAsync();
      },
      onPanResponderMove: (_, g) => {
        const target = targetFor(g.dx);
        swipeTarget.current = target;
        setSwipeSeek({ target, delta: target - swipeStart.current });
      },
      onPanResponderRelease: () => {
        player.currentTime = swipeTarget.current;
        setCurrentTime(swipeTarget.current);
        setSwipeSeek(null);
      },
      onPanResponderTerminate: () => setSwipeSeek(null),
    })
  ).current;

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

  const burstHeart = (x, y) => {
    setHeartPos({ x, y });
    heartScale.setValue(0);
    heartOpacity.setValue(1);
    Animated.parallel([
      Animated.spring(heartScale, {
        toValue: 1,
        friction: 4,
        tension: 80,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(400),
        Animated.timing(heartOpacity, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  };

  const handleTap = (e) => {
    // A hold (focus toggle / fast-forward) is not a tap
    if (suppressTap.current) {
      suppressTap.current = false;
      return;
    }

    const now = Date.now();
    const { locationX, locationY } = e.nativeEvent;

    if (lastTap.current && now - lastTap.current < DOUBLE_TAP_DELAY) {
      // Double tap — like it!
      lastTap.current = null;
      onDoubleTapLike(); // Lifts state up to VideoFeed → FloatingPill
      burstHeart(locationX, locationY);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } else {
      // Single tap — pause/play (with small delay to wait for potential second tap)
      lastTap.current = now;
      setTimeout(() => {
        if (lastTap.current === now) {
          // No second tap came — treat as single tap
          if (player.playing) {
            player.pause();
            setIsPausedByUser(true);
          } else {
            player.play();
            setIsPausedByUser(false);
          }
        }
      }, DOUBLE_TAP_DELAY);
    }
  };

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

  // The Fullscreen button lives in the top bar: hand it this video's "enter" action
  // while the video is landscape, active and not already fullscreen.
  const enterRef = useRef(enterFullscreen);
  enterRef.current = enterFullscreen;
  const fullscreenAction = useMemo(() => ({ enter: () => enterRef.current() }), []);
  const canFullscreen = isLandscapeVideo && isActive && !focusMode && !isFullscreen;
  useEffect(() => {
    if (!canFullscreen) return undefined;
    setFullscreenAction(fullscreenAction);
    return () => clearFullscreenAction(fullscreenAction);
  }, [canFullscreen, fullscreenAction]);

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

  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  // While playing the bar is a thin, non-interactive line along the very bottom edge.
  // It stays visible in focus mode too. When paused (or while scrubbing) it grows
  // so it is easy to grab, and the time is shown big in the middle of the screen.
  const seekExpanded = isPausedByUser || isSeeking;

  const body = (
    <View style={[styles.videoContainer, isFullscreen && styles.fullscreenContainer]}>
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

      {/* Seek bar: thin line while playing, large scrubber while paused */}
      {isSeeking && !isFullscreen && (
        <View style={styles.seekClock} pointerEvents="none">
          <Text style={styles.seekClockNow}>{formatTime(currentTime)}</Text>
          <Text style={styles.seekClockTotal}> / {formatTime(duration)}</Text>
        </View>
      )}
      {!isFullscreen && (
        <View
          ref={progressBarRef}
          collapsable={false}
          pointerEvents={seekExpanded ? 'auto' : 'none'}
          style={seekExpanded ? styles.seekHitAreaExpanded : styles.progressHitArea}
          {...progressPanResponder.panHandlers}>
          <View style={seekExpanded ? styles.seekTrackExpanded : styles.progressContainer}>
            <View style={[styles.progressBar, { width: `${progressPercent}%` }]} />
            {seekExpanded && (
              <View
                style={[
                  styles.seekThumb,
                  isSeeking && styles.seekThumbActive,
                  { left: `${progressPercent}%` },
                ]}
              />
            )}
          </View>
        </View>
      )}

      {/* Full-screen gestures: swipe left/right = seek, tap = pause, double tap = like,
          hold = focus mode (hide/show buttons). They all keep working in focus mode. */}
      <View
        style={StyleSheet.absoluteFill}
        onTouchStart={isFullscreen ? showControls : undefined}
        {...swipeResponder.panHandlers}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={handleTap}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}>
          {isFastForwarding && (
            <View style={styles.fastForwardIndicator} pointerEvents="none">
              <Text style={styles.fastForwardText}>{playbackSpeed}x &gt;&gt;</Text>
            </View>
          )}
          {isPausedByUser && isActive && !focusMode && (
            <View style={styles.pauseOverlay}>
              <PlayBadge />
              {!isFullscreen && (
                <TouchableOpacity
                  style={[styles.fitToggle, isLandscapeVideo && styles.fitToggleRaised]}
                  onPress={toggleFit}
                  activeOpacity={0.7}>
                  <Ionicons
                    name={contentFit === 'cover' ? 'scan-outline' : 'expand-outline'}
                    size={18}
                    color="#fff"
                  />
                </TouchableOpacity>
              )}
            </View>
          )}
        </Pressable>
      </View>

      {isFullscreen && (
        <>
          {/* Thin line along the bottom edge: visible when the panel has faded out. */}
          <Animated.View
            style={[styles.fsThinLine, { opacity: Animated.subtract(1, controlsOpacity) }]}
            pointerEvents="none">
            <View style={[styles.progressBar, { width: `${progressPercent}%` }]} />
          </Animated.View>

          {!focusMode && (
            <>
              <Animated.View
                style={[styles.fsExitWrap, { opacity: controlsOpacity }]}
                pointerEvents={fsShown ? 'auto' : 'none'}>
                <TouchableOpacity
                  style={styles.fsGlassButton}
                  activeOpacity={0.75}
                  hitSlop={8}
                  onPress={exitFullscreen}>
                  <Ionicons name="contract" size={20} color="#fff" />
                </TouchableOpacity>
              </Animated.View>

              <Animated.View
                style={[styles.fsPanelWrap, { opacity: controlsOpacity }]}
                pointerEvents={fsShown ? 'box-none' : 'none'}
                onTouchStart={showControls}>
                <LinearGradient
                  colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.55)']}
                  style={styles.fsScrim}
                  pointerEvents="none"
                />
                <View style={styles.fsPanel}>
                  <View style={styles.fsTransport}>
                    <TouchableOpacity
                      style={styles.fsTransportButton}
                      activeOpacity={0.7}
                      hitSlop={6}
                      onPress={() => skipBy(-10)}>
                      <MaterialIcons name="replay-10" size={26} color="#fff" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.fsPlayButton}
                      activeOpacity={0.8}
                      onPress={togglePlayback}>
                      <Ionicons name={isPausedByUser ? 'play' : 'pause'} size={22} color="#000" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.fsTransportButton}
                      activeOpacity={0.7}
                      hitSlop={6}
                      onPress={() => skipBy(10)}>
                      <MaterialIcons name="forward-10" size={26} color="#fff" />
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.fsTime}>{formatTime(currentTime)}</Text>
                  <View
                    ref={progressBarRef}
                    collapsable={false}
                    style={styles.fsSeekHit}
                    {...progressPanResponder.panHandlers}>
                    <View style={styles.fsTrack}>
                      <View style={[styles.fsFill, { width: `${progressPercent}%` }]} />
                      <View
                        style={[
                          styles.fsThumb,
                          isSeeking && styles.fsThumbActive,
                          { left: `${progressPercent}%` },
                        ]}
                      />
                    </View>
                  </View>
                  <Text style={[styles.fsTime, styles.fsTimeTotal]}>{formatTime(duration)}</Text>
                </View>
              </Animated.View>
            </>
          )}
        </>
      )}

      {swipeSeek && (
        <View style={styles.swipeSeekBadge} pointerEvents="none">
          <Text style={styles.swipeSeekDelta}>
            {swipeSeek.delta >= 0 ? '+' : '−'}
            {Math.abs(Math.round(swipeSeek.delta))}s
          </Text>
          <Text style={styles.swipeSeekTime}>
            {formatTime(swipeSeek.target)} / {formatTime(duration)}
          </Text>
        </View>
      )}

      {isRemote && isBuffering && !playError && (
        <View style={styles.centerOverlay} pointerEvents="none">
          <ActivityIndicator size="large" color="rgba(255,255,255,0.85)" />
        </View>
      )}

      {playError && (
        <View style={styles.centerOverlay} pointerEvents="none">
          <Ionicons name="cloud-offline-outline" size={42} color="rgba(255,255,255,0.7)" />
          <Text style={styles.errorText}>
            Video gagal diputar.
            {isRemote ? '\nLink mungkin kedaluwarsa — feed akan dimuat ulang.' : ''}
          </Text>
        </View>
      )}

      {/* Floating heart burst on double-tap */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.heartBurst,
          {
            left: heartPos.x - 45,
            top: heartPos.y - 45,
            opacity: heartOpacity,
            transform: [{ scale: heartScale }],
          },
        ]}>
        <Ionicons name="heart" size={90} color="#ff2b54" />
      </Animated.View>
    </View>
  );

  // Fullscreen moves the whole player UI into a Modal; the feed slot stays black.
  if (isFullscreen) {
    return (
      <>
        <View style={styles.fullscreenPlaceholder} />
        <Modal
          visible
          animationType="none"
          transparent={false}
          statusBarTranslucent
          navigationBarTranslucent
          supportedOrientations={['landscape', 'landscape-left', 'landscape-right']}
          onRequestClose={exitFullscreen}>
          {body}
        </Modal>
      </>
    );
  }
  return body;
}

// Still image from a Discord channel: double-tap to like, long-press to hide UI.
function ImageItem({
  asset,
  defaultFit,
  onDoubleTapLike,
  onToggleFocus,
  isActive,
  playlist,
  onSlideChange,
  onZoomLock,
}) {
  const [contentFit, setContentFit] = useState(defaultFit);
  // The pictures of a carousel; completed from the catalog when it comes on screen.
  const [images, setImages] = useState(asset.images);
  useEffect(() => {
    if (!isActive || !(asset.images?.length > 1) || !playlist?.completeAlbum) return undefined;
    let alive = true;
    playlist.completeAlbum(asset).then((full) => alive && full && setImages(full));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive, asset.id]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const heartScale = useRef(new Animated.Value(0)).current;
  const heartOpacity = useRef(new Animated.Value(0)).current;
  const [heartPos, setHeartPos] = useState({ x: 0, y: 0 });
  const lastTap = useRef(null);

  const handleTap = (e) => {
    const now = Date.now();
    const { locationX, locationY } = e.nativeEvent;
    if (lastTap.current && now - lastTap.current < 300) {
      lastTap.current = null;
      onDoubleTapLike();
      setHeartPos({ x: locationX, y: locationY });
      heartScale.setValue(0);
      heartOpacity.setValue(1);
      Animated.parallel([
        Animated.spring(heartScale, {
          toValue: 1,
          friction: 4,
          tension: 80,
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(400),
          Animated.timing(heartOpacity, { toValue: 0, duration: 300, useNativeDriver: true }),
        ]),
      ]).start();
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
    <View style={styles.videoContainer}>
      {isCarousel ? (
        <ImageCarousel
          images={images}
          contentFit={contentFit}
          onPress={handleTap}
          onLongPress={handleLongPress}
          onIndexChange={onSlideChange}
          onLockChange={onZoomLock}
        />
      ) : (
        <ZoomableView
          resetKey={isActive}
          onLockChange={onZoomLock}
          natural={{ w: asset.width, h: asset.height }}>
          <Image
            source={{ uri: asset.uri }}
            style={styles.video}
            resizeMode={contentFit === 'cover' ? 'cover' : 'contain'}
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
          />
          {!loaded && !failed && (
            <View style={styles.centerOverlay} pointerEvents="none">
              <ActivityIndicator size="large" color="rgba(255,255,255,0.85)" />
            </View>
          )}
          {failed && (
            <View style={styles.centerOverlay} pointerEvents="none">
              <Ionicons name="image-outline" size={42} color="rgba(255,255,255,0.6)" />
              <Text style={styles.errorText}>Gambar gagal dimuat.</Text>
            </View>
          )}
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={handleTap}
            delayLongPress={400}
            onLongPress={handleLongPress}
          />
        </ZoomableView>
      )}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.heartBurst,
          {
            left: heartPos.x - 45,
            top: heartPos.y - 45,
            opacity: heartOpacity,
            transform: [{ scale: heartScale }],
          },
        ]}>
        <Ionicons name="heart" size={90} color="#ff2b54" />
      </Animated.View>
    </View>
  );
}

// TikTok-style caption: author, channel and message text from Discord.
function DiscordCaption({ asset, picker, playlist }) {
  const [open, setOpen] = useState(false);
  const [openThread, setOpenThread] = useState(false);
  const [anchor, setAnchor] = useState(null);
  const chipRef = useRef(null);
  const threadChipRef = useRef(null);
  const partChipRef = useRef(null);
  // Playlist: other parts of this (split) video, read from the channel on first tap.
  const [openPart, setOpenPart] = useState(false);
  const [parts, setParts] = useState(null);
  const isPikpak = asset.source === 'pikpak';
  const canPick = !isPikpak && picker?.channels?.length > 1;

  // Threads of this item's channel. The thread drop-down works like the channel one.
  const threadList = (!isPikpak && picker?.threads?.[asset.parentId]) || [];
  const canPickThread = threadList.length > 0;
  const parentChannel = picker?.channels?.find((c) => c.id === asset.parentId);
  const isForum = parentChannel?.type === 15 || parentChannel?.type === 16;
  const threadRows = [
    {
      id: null,
      label: picker?.includeThreads || isForum ? 'Semua thread' : 'Channel utama',
    },
    ...(picker?.includeThreads && !isForum
      ? [{ id: MAIN_ONLY, label: 'Hanya channel utama' }]
      : []),
    ...threadList.map((t) => ({ id: t.id, label: t.name })),
  ];
  const activeThreadId =
    picker?.activeChannelId === asset.parentId ? picker?.activeThreadId || null : null;
  const channelRows = [
    { id: null, label: 'Semua channel' },
    ...(picker?.channels || []).map((c) => ({ id: c.id, label: `#${c.name}` })),
  ];

  const openPicker = () => {
    chipRef.current?.measureInWindow((x, y) => {
      setAnchor({ x, y });
      setOpen(true);
    });
  };
  const partCount = playlist?.partCount?.(asset) ?? null;
  const canPickPart =
    !!playlist &&
    asset.partNo != null &&
    !!asset.partStrong &&
    !(partCount === 1 && !(asset.partTotal > 1));
  const partRows = (parts || []).map((p) => ({ id: p.id, label: partLabel(p) }));
  const openPartPicker = () => {
    if (playlist.onOpen) {
      playlist.onOpen(asset);
      return;
    }
    partChipRef.current?.measureInWindow((x, y) => {
      setAnchor({ x, y });
      setOpenPart(true);
    });
    if (!parts) {
      playlist
        .fetchParts(asset)
        .then(setParts)
        .catch(() => setParts([]));
    }
  };
  const openThreadPicker = () => {
    threadChipRef.current?.measureInWindow((x, y) => {
      setAnchor({ x, y });
      setOpenThread(true);
    });
  };

  // "@Server #channel" on top, who posted it (and the thread) below, then the text.
  const server = isPikpak ? asset.filename : asset.guildName || asset.author;
  const channelLabel = `#${asset.channelName}`;
  const byLine = isPikpak
    ? null
    : [
        asset.guildName ? asset.author : null,
        asset.threadName && !canPickThread ? `thread: ${asset.threadName}` : null,
      ]
        .filter(Boolean)
        .join('  ·  ');

  return (
    <>
      <LinearGradient
        colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.55)']}
        style={styles.captionShade}
        pointerEvents="none"
      />
      <View style={styles.captionBox} pointerEvents="box-none">
        <View style={styles.captionTitleRow} pointerEvents="box-none">
          <Text style={styles.captionAuthor} numberOfLines={1} pointerEvents="none">
            {isPikpak ? server : `@${server}`}
          </Text>
          {isPikpak ? (
            <Text style={styles.captionChannel} numberOfLines={1} pointerEvents="none">
              {`  ·  ${asset.channelName}`}
            </Text>
          ) : (
            <Pressable
              ref={chipRef}
              collapsable={false}
              disabled={!canPick}
              onPress={openPicker}
              hitSlop={8}
              style={styles.channelChip}>
              <Text style={styles.channelChipText} numberOfLines={1}>
                {channelLabel}
              </Text>
              {canPick && <Ionicons name="chevron-down" size={13} color="#fff" />}
            </Pressable>
          )}
          {canPickPart && (
            <Pressable
              ref={partChipRef}
              collapsable={false}
              onPress={openPartPicker}
              hitSlop={8}
              style={styles.channelChip}>
              <Ionicons name="list" size={12} color="#fff" />
              <Text style={styles.channelChipText} numberOfLines={1}>
                {playlist.onOpen
                  ? `Playlist · ${partCount > 1 ? `${partCount} part` : partLabel(asset)}`
                  : partLabel(asset)}
              </Text>
              <Ionicons
                name={playlist.onOpen ? 'chevron-forward' : 'chevron-down'}
                size={13}
                color="#fff"
              />
            </Pressable>
          )}
          {canPickThread && (
            <Pressable
              ref={threadChipRef}
              collapsable={false}
              onPress={openThreadPicker}
              hitSlop={8}
              style={styles.channelChip}>
              <Ionicons name="chatbubbles-outline" size={12} color="#fff" />
              <Text style={styles.channelChipText} numberOfLines={1}>
                {asset.threadName || 'thread'}
              </Text>
              <Ionicons name="chevron-down" size={13} color="#fff" />
            </Pressable>
          )}
        </View>
        {!!byLine && (
          <Text style={styles.captionBy} numberOfLines={1} pointerEvents="none">
            {byLine}
          </Text>
        )}
        {!!asset.caption && !isPikpak && (
          <Text style={styles.captionText} numberOfLines={3} pointerEvents="none">
            {asset.caption}
          </Text>
        )}
      </View>
      {canPick && (
        <ChannelPicker
          visible={open}
          anchor={anchor}
          rows={channelRows}
          activeId={picker.activeChannelId}
          onSelect={picker.onSelect}
          onClose={() => setOpen(false)}
        />
      )}
      {canPickPart && (
        <ChannelPicker
          visible={openPart}
          anchor={anchor}
          rows={partRows}
          loading={!parts}
          activeId={asset.id}
          onSelect={(id) => {
            const part = parts?.find((p) => p.id === id);
            if (part) playlist.playPart(asset, part);
          }}
          onClose={() => setOpenPart(false)}
        />
      )}
      {canPickThread && (
        <ChannelPicker
          visible={openThread}
          anchor={anchor}
          rows={threadRows}
          activeId={activeThreadId}
          onSelect={(id) => picker.onSelectThread(asset.parentId, id)}
          onClose={() => setOpenThread(false)}
        />
      )}
    </>
  );
}

function VideoThumbnail({ asset, contentFit, opacity = 1, pointerEvents = 'auto' }) {
  // Never hand a remote video file to <Image>: it would download the whole clip.
  const thumbUri =
    asset.source === 'discord' || asset.source === 'pikpak' ? asset.posterUri : asset.uri;
  if (!thumbUri) {
    return (
      <Animated.View
        pointerEvents={pointerEvents}
        style={[styles.thumbnailContainer, styles.absoluteLayer, { opacity }]}
      />
    );
  }
  return (
    <Animated.View
      pointerEvents={pointerEvents}
      style={[
        styles.thumbnailContainer,
        { opacity, position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1 },
      ]}>
      {/* 
          Using the video URI as an Image source is a high-performance 
          way to show the first frame/poster without starting the decoder.
      */}
      <Animated.Image
        source={{ uri: thumbUri }}
        style={[styles.video]}
        resizeMode={contentFit === 'cover' ? 'cover' : 'contain'}
      />
      <View style={styles.thumbnailOverlay} />
    </Animated.View>
  );
}

function VideoItemBody({
  asset,
  isActive,
  isVisible,
  feedHeight,
  defaultFit,
  isLiked,
  onDoubleTapLike,
  playbackSpeed,
  focusMode,
  onToggleFocus,
  onMediaError,
  hideOverlay,
  channelPicker,
  playlist,
  onSlideChange,
  onZoomLock,
}) {
  const [isPlayerReady, setIsPlayerReady] = useState(false);
  const isImage = asset.kind === 'image';
  const showCaption = (asset.source === 'discord' || asset.source === 'pikpak') && !hideOverlay;
  const posterOpacity = useRef(new Animated.Value(1)).current;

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

  if (isImage) {
    return (
      <View style={[styles.container, { height: feedHeight }]}>
        {isVisible ? (
          <ImageItem
            asset={asset}
            defaultFit={defaultFit}
            onDoubleTapLike={onDoubleTapLike}
            onToggleFocus={onToggleFocus}
            isActive={isActive}
            playlist={playlist}
            onSlideChange={onSlideChange}
            onZoomLock={onZoomLock}
          />
        ) : (
          <View style={styles.placeholder}>
            <View style={styles.skelCard} />
          </View>
        )}
        {showCaption && <DiscordCaption asset={asset} picker={channelPicker} playlist={playlist} />}
      </View>
    );
  }

  return (
    <View style={[styles.container, { height: feedHeight }]}>
      {/* 
          STRICT STABILITY FIX:
          We ONLY mount ActiveVideoItem (and its player) if 'isActive' is true.
          This guarantees exactly ONE hardware decoder is active at any time.
      */}
      {isActive ? (
        <View style={styles.videoContainer}>
          {/* The Thumbnail base layer */}
          <VideoThumbnail
            asset={asset}
            contentFit={defaultFit}
            opacity={posterOpacity}
            pointerEvents="none"
          />
          {/* The Player layer */}
          <ActiveVideoItem
            asset={asset}
            isActive={isActive}
            defaultFit={defaultFit}
            isLiked={isLiked}
            onDoubleTapLike={onDoubleTapLike}
            onReady={() => setIsPlayerReady(true)}
            playbackSpeed={playbackSpeed}
            focusMode={focusMode}
            onToggleFocus={onToggleFocus}
            onMediaError={onMediaError}
            playlist={playlist}
          />
        </View>
      ) : isVisible ? (
        <VideoThumbnail asset={asset} contentFit={defaultFit} />
      ) : (
        <View style={styles.placeholder}>
          {/* Use a card skeleton while offscreen for visual stability */}
          <View style={styles.skelCard} />
        </View>
      )}
      {showCaption && <DiscordCaption asset={asset} picker={channelPicker} playlist={playlist} />}
    </View>
  );
}

/**
 * A search result that has no link yet (links expire, so they are fetched when the item gets
 * close to the screen). Shows the name and a spinner until it is replaced by the real item.
 */
function StubItem({ asset, feedHeight }) {
  return (
    <View style={[styles.container, { height: feedHeight }]}>
      <View style={styles.centerOverlay}>
        {asset.failed ? (
          <Ionicons name="alert-circle-outline" size={42} color="rgba(255,255,255,0.6)" />
        ) : (
          <ActivityIndicator size="large" color="rgba(255,255,255,0.85)" />
        )}
        <Text style={styles.stubName} numberOfLines={3}>
          {asset.filename}
        </Text>
        {asset.failed && (
          <Text style={styles.errorText}>Tidak tersedia (pesannya sudah dihapus?)</Text>
        )}
      </View>
    </View>
  );
}

export default function VideoItem(props) {
  // A separate component for each kind, so their hooks never mix.
  return props.asset.stub ? <StubItem {...props} /> : <VideoItemBody {...props} />;
}

const styles = StyleSheet.create({
  stubName: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    paddingHorizontal: 36,
    marginTop: 14,
  },
  container: {
    width: '100%',
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoContainer: {
    width: '100%',
    height: '100%',
  },
  fullscreenContainer: { flex: 1, backgroundColor: '#000' },
  fullscreenPlaceholder: { ...StyleSheet.absoluteFillObject, backgroundColor: '#000' },
  thumbnailContainer: {
    width: '100%',
    height: '100%',
    backgroundColor: '#000',
  },
  absoluteLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1,
  },
  centerOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 150,
  },
  errorText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 10,
    lineHeight: 19,
    paddingHorizontal: 40,
  },
  captionShade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 260,
    zIndex: 110,
  },
  captionBox: {
    position: 'absolute',
    left: 14,
    right: 84, // leaves room for the action buttons on the right
    bottom: 40,
    zIndex: 120,
  },
  captionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  captionAuthor: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
    flexShrink: 1,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  channelChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.18)',
    maxWidth: 190,
  },
  channelChipText: { color: '#fff', fontSize: 13, fontWeight: '700', flexShrink: 1 },
  captionBy: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 3,
  },
  captionChannel: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 13,
    fontWeight: '600',
  },
  captionText: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 14,
    lineHeight: 19,
    marginTop: 4,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  thumbnailOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  video: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    width: '100%',
    height: '100%',
    backgroundColor: '#050505',
    alignItems: 'center',
    justifyContent: 'center',
  },
  skelCard: {
    width: '90%',
    height: '60%',
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  pauseOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.1)',
  },
  playBadge: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(20,20,20,0.45)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  // The play triangle looks off-centre in a circle unless nudged right.
  playBadgeGlyph: { marginLeft: 5 },
  fitToggle: {
    position: 'absolute',
    bottom: 168,
    right: 20,
    backgroundColor: 'rgba(30, 30, 30, 0.7)',
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    zIndex: 100,
  },
  fitToggleRaised: { bottom: 214 },
  // ---------- Fullscreen (landscape) UI: glass panel in the ReelOFF style ----------
  fsExitWrap: { position: 'absolute', top: 18, left: 44, zIndex: 280 },
  fsGlassButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(30, 30, 30, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  fsThinLine: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: 'rgba(255,255,255,0.15)',
    zIndex: 290,
  },
  fsPanelWrap: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 44,
    paddingBottom: 26,
    paddingTop: 48,
    zIndex: 300,
  },
  fsScrim: { ...StyleSheet.absoluteFillObject },
  fsPanel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingLeft: 10,
    paddingRight: 18,
    borderRadius: 34,
    backgroundColor: 'rgba(30, 30, 30, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  fsTransport: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  fsTransportButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  fsPlayButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  fsTime: {
    minWidth: 40,
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  fsTimeTotal: { color: 'rgba(255,255,255,0.7)' },
  // The hit area is taller than the track so the thick bar is easy to grab; its
  // side margin leaves room for the round thumb at both ends.
  fsSeekHit: { flex: 1, height: 40, marginHorizontal: 9, justifyContent: 'center' },
  fsTrack: {
    width: '100%',
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.28)',
    justifyContent: 'center',
  },
  fsFill: { height: '100%', borderRadius: 4, backgroundColor: '#fff' },
  fsThumb: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    marginLeft: -9,
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.35,
    shadowRadius: 3,
    elevation: 4,
  },
  fsThumbActive: { width: 24, height: 24, borderRadius: 12, marginLeft: -12 },
  heartBurst: {
    position: 'absolute',
    width: 90,
    height: 90,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 200,
    pointerEvents: 'none',
  },
  // Seekable progress bar
  progressHitArea: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    justifyContent: 'flex-end',
    zIndex: 300,
  },
  progressContainer: {
    width: '100%',
    height: 3,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  seekHitAreaExpanded: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 44, // generous touch target along the bottom edge
    justifyContent: 'center',
    zIndex: 300,
  },
  seekClock: {
    position: 'absolute',
    top: '42%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'baseline',
    zIndex: 300,
  },
  seekClockNow: {
    color: '#fff',
    fontSize: 40,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(0,0,0,0.7)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 8,
  },
  seekClockTotal: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(0,0,0,0.7)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 8,
  },
  seekTrackExpanded: {
    width: '100%',
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.28)',
    justifyContent: 'center',
  },
  progressBar: {
    height: '100%',
    backgroundColor: '#fff',
  },
  seekThumbActive: {
    width: 20,
    height: 20,
    borderRadius: 10,
    top: -7.5,
    marginLeft: -10,
  },
  seekThumb: {
    position: 'absolute',
    top: -4.5,
    marginLeft: -7,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
    elevation: 3,
  },
  swipeSeekBadge: {
    position: 'absolute',
    alignSelf: 'center',
    top: '42%',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 18,
    zIndex: 260,
  },
  swipeSeekDelta: { color: '#fff', fontSize: 28, fontWeight: '800' },
  swipeSeekTime: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  fastForwardIndicator: {
    position: 'absolute',
    right: 30,
    top: '50%',
    marginTop: -20,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    zIndex: 250,
  },
  fastForwardText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
});
