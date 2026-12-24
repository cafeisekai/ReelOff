import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { PanResponder } from 'react-native';

const DOUBLE_TAP_DELAY = 300;
const LONG_PRESS_DURATION = 400;

/**
 * Gestur di atas video, sama dengan 2.0: ketuk = jeda, ketuk dua kali = suka, tahan kiri/tengah =
 * mode fokus, tahan sisi kanan = percepat, geser mendatar = seek (diterapkan saat dilepas).
 */
export function useVideoGestures({
  player,
  duration,
  windowWidth,
  playbackSpeed,
  latest, // ref: { duration }
  setCurrentTime,
  setIsPausedByUser,
  setIsFastForwarding,
  setScrub,
  onToggleFocus,
  onDoubleTapLike,
  burstHeart,
}) {
  const widthRef = useRef(windowWidth);
  widthRef.current = windowWidth;
  const fastForwardInterval = useRef(null);
  const longPressTimer = useRef(null);
  // Set when a hold already did something (toggled focus mode / fast-forwarded), so
  // the tap that Pressable still reports on release does not also pause the video.
  const suppressTap = useRef(false);
  const fastForwardStartedAt = useRef(0);
  const lastTap = useRef(null);

  useEffect(() => {
    return () => {
      if (longPressTimer.current) clearTimeout(longPressTimer.current);
      if (fastForwardInterval.current) clearInterval(fastForwardInterval.current);
    };
  }, []);

  // ============================================================
  // GESTURE: PressIn / PressOut for long press + fast forward
  // ============================================================
  const onPressIn = (e) => {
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

  const onPressOut = () => {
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

  const onPress = (e) => {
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
      onDoubleTapLike();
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

  // ============================================================
  // GESTURE: horizontal swipe on the video = seek backward/forward.
  // Only claims the touch when the movement is clearly horizontal, so the
  // vertical feed scroll, taps, double-tap like and long-press keep working.
  // The seek is applied on release; while swiping the clock is shown.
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
        swipeTarget.current = targetFor(g.dx);
        setScrub({ target: swipeTarget.current });
      },
      onPanResponderRelease: () => {
        player.currentTime = swipeTarget.current;
        setCurrentTime(swipeTarget.current);
        setScrub(null);
      },
      onPanResponderTerminate: () => setScrub(null),
    })
  ).current;

  return {
    pressHandlers: { onPress, onPressIn, onPressOut },
    swipeHandlers: swipeResponder.panHandlers,
  };
}
