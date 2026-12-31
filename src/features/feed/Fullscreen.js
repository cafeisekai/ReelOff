import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import FullscreenControls, { Control, EDGE, SpeedGuide } from './FullscreenControls';
import FullscreenPanel from './FullscreenPanel';
import { SeekClock } from './SeekBar';
import ZoomableView from './ZoomableView';
import { NORMAL, SPEEDS, neighbours } from './fullscreenMath';
import { useFullscreenGestures } from './useFullscreenGestures';
import { HideBars } from '../../ui/HideBars';
import { ToastHost } from '../../ui/toast';
import { OVER, SPACE } from '../../ui/tokens';
import CollectionSaveSheet from '../library/CollectionSaveSheet';

const HIDE_MS = 2000;

/** Tampil 2 detik lalu sembunyi sendiri; `hold` menahannya tetap tampil. */
function useFading(initial, hold) {
  const [shown, setShown] = useState(initial);
  const [nudge, setNudge] = useState(0);
  const opacity = useRef(new Animated.Value(initial ? 1 : 0)).current;
  useEffect(() => {
    if (!shown || hold) return undefined;
    const timer = setTimeout(() => setShown(false), HIDE_MS);
    return () => clearTimeout(timer);
  }, [shown, hold, nudge]);
  useEffect(() => {
    Animated.timing(opacity, {
      toValue: shown ? 1 : 0,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }, [shown, opacity]);
  const show = useCallback(() => {
    setShown(true);
    setNudge((n) => n + 1);
  }, []);
  const hide = useCallback(() => setShown(false), []);
  return { shown, opacity, show, hide };
}

/**
 * Layar penuh mendatar. Semua setelan di sini hanya berlaku sampai layar penuh ditutup.
 * renderPicture(fit) = gambar videonya; children = tanda memuat dan pesan gagal.
 * parts = video di daftar putar (kosong bila bukan daftar putar); onPart mengganti video.
 * endedRef diisi dengan yang harus terjadi saat video habis.
 */
export default function Fullscreen({
  player,
  item,
  parts,
  duration,
  currentTime,
  setCurrentTime,
  paused,
  setPaused,
  fast,
  getParts,
  renderPicture,
  onPart,
  onExit,
  endedRef,
  children,
}) {
  const { width } = useWindowDimensions();
  const [locked, setLocked] = useState(false);
  const [page, setPage] = useState(null);
  const [saving, setSaving] = useState(false);
  const [target, setTarget] = useState(null); // tujuan selama seek
  const [hold, setHold] = useState(null); // kecepatan sementara (urutan di SPEEDS)
  const [session, setSession] = useState({
    speed: NORMAL,
    fit: 'contain',
    muted: false,
    follow: true,
    repeat: true,
  });
  const controls = useFading(true, target != null);
  const lock = useFading(false, false);
  const { index, prev, next } = neighbours(parts, item.id);

  // Suara tetap wajar saat dipercepat atau diperlambat.
  useEffect(() => {
    player.preservesPitch = true;
  }, [player]);
  const rate = hold == null ? session.speed : SPEEDS[hold];
  useEffect(() => {
    player.playbackRate = rate;
  }, [player, rate, item.id]);
  useEffect(() => {
    player.muted = session.muted;
  }, [player, session.muted]);
  useEffect(
    () => () => {
      try {
        player.playbackRate = NORMAL;
        player.muted = false;
      } catch (_) {
        // pemutarnya sudah dilepas bersama halamannya
      }
    },
    [player]
  );

  const seek = (at) => {
    player.currentTime = at;
    setCurrentTime(at);
  };
  const play = () => {
    if (duration > 0 && (player.currentTime || 0) >= duration - 0.3) seek(0);
    player.play();
    setPaused(false);
  };
  const go = (part) => {
    Haptics.selectionAsync();
    controls.show();
    onPart(part);
  };

  endedRef.current = () => {
    if (next && session.follow) return onPart(next);
    if (parts.length > 1 || session.repeat) {
      seek(0);
      return player.play();
    }
    setPaused(true);
    return controls.show();
  };
  useEffect(
    () => () => {
      endedRef.current = null;
    },
    [endedRef]
  );

  const gestures = useFullscreenGestures({
    player,
    duration,
    width,
    fast,
    onTap: () => (controls.shown ? controls.hide() : controls.show()),
    onHold: (at) => {
      controls.hide();
      setHold(at);
    },
    onScrub: setTarget,
    onSeek: seek,
  });

  const openPage = (name) => {
    controls.hide();
    setPage(name);
  };

  return (
    <Modal
      visible
      animationType="none"
      transparent={false}
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['landscape', 'landscape-left', 'landscape-right']}
      onRequestClose={() => (page ? setPage(null) : onExit())}>
      <HideBars />
      <View style={styles.screen} testID="layar-penuh">
        <ZoomableView
          style={StyleSheet.absoluteFill}
          resetKey={item.id}
          natural={{ w: item.width, h: item.height }}>
          {renderPicture(session.fit)}
          <View
            testID="fs-gestur"
            collapsable={false}
            style={StyleSheet.absoluteFill}
            {...gestures}
          />
        </ZoomableView>

        {children}

        <FullscreenControls
          opacity={controls.opacity}
          shown={controls.shown}
          item={item}
          parts={parts}
          index={index}
          paused={paused}
          duration={duration}
          at={target ?? currentTime}
          scrubbing={target != null}
          onExit={onExit}
          onMenu={() => openPage('menu')}
          onList={() => openPage('list')}
          onLock={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            setLocked(true);
            controls.hide();
            lock.show();
          }}
          onTogglePlay={() => {
            Haptics.selectionAsync();
            controls.show();
            if (!paused) {
              player.pause();
              setPaused(true);
            } else play();
          }}
          onPrev={prev && (() => go(prev))}
          onNext={next && (() => go(next))}
          onScrub={setTarget}
          onSeek={seek}
        />

        {target != null && <SeekClock target={target} duration={duration} style={styles.clock} />}
        {hold != null && <SpeedGuide index={hold} />}

        {/* Terkunci: semua sentuhan berhenti di sini dan hanya menampilkan tombol kunci. */}
        {locked && (
          <Pressable
            testID="fs-terkunci"
            style={styles.shield}
            onPress={() => (lock.shown ? lock.hide() : lock.show())}>
            <Animated.View
              pointerEvents={lock.shown ? 'auto' : 'none'}
              style={[styles.lock, { opacity: Animated.multiply(lock.opacity, 0.5) }]}>
              <Control
                icon="lock"
                label="Buka kunci"
                size={24}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  setLocked(false);
                  controls.show();
                }}
              />
            </Animated.View>
          </Pressable>
        )}

        <FullscreenPanel
          page={page}
          setPage={setPage}
          item={item}
          parts={parts}
          index={index}
          onPart={go}
          getParts={getParts}
          session={session}
          setSession={setSession}
          onSave={() => {
            setPage(null);
            setSaving(true);
          }}
        />
        {saving && <CollectionSaveSheet visible item={item} onClose={() => setSaving(false)} />}
      </View>
      <ToastHost />
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: OVER.black },
  clock: { top: '42%' },
  shield: { ...StyleSheet.absoluteFillObject, zIndex: 340 },
  // Tepat di tempat tombol kunci pada kontrol.
  lock: { position: 'absolute', left: EDGE, bottom: SPACE.m + 6 },
});
