import { LinearGradient } from 'expo-linear-gradient';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { clock } from '../../data/items';
import Icon from '../../ui/Icon';
import Txt from '../../ui/Txt';
import { OVER } from '../../ui/tokens';

/** Tombol layar penuh (mendatar), sama dengan 2.0: garis tipis, tombol keluar, panel kontrol. */
export default function FullscreenControls({
  opacity,
  shown,
  hideButtons,
  onExit,
  onTouch,
  onSkip,
  onTogglePlay,
  paused,
  currentTime,
  duration,
  isSeeking,
  barRef,
  barHandlers,
}) {
  const percent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  return (
    <>
      {/* Thin line along the bottom edge: visible when the panel has faded out. */}
      <Animated.View
        style={[styles.thinLine, { opacity: Animated.subtract(1, opacity) }]}
        pointerEvents="none">
        <View style={[styles.thinFill, { width: `${percent}%` }]} />
      </Animated.View>

      {!hideButtons && (
        <>
          <Animated.View style={[styles.exit, { opacity }]} pointerEvents={shown ? 'auto' : 'none'}>
            <Pressable
              style={styles.glass}
              accessibilityLabel="Keluar dari layar penuh"
              hitSlop={8}
              onPress={onExit}>
              <Icon name="contract" size={20} color={OVER.white} />
            </Pressable>
          </Animated.View>

          <Animated.View
            style={[styles.panelWrap, { opacity }]}
            pointerEvents={shown ? 'box-none' : 'none'}
            onTouchStart={onTouch}>
            <LinearGradient
              colors={[OVER.shade0, OVER.shade1]}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <View style={styles.panel}>
              <View style={styles.transport}>
                <Pressable
                  style={styles.transportButton}
                  accessibilityLabel="Mundur 10 detik"
                  hitSlop={6}
                  onPress={() => onSkip(-10)}>
                  <Icon set="mi" name="replay-10" size={26} color={OVER.white} />
                </Pressable>
                <Pressable
                  style={styles.play}
                  accessibilityLabel={paused ? 'Putar' : 'Jeda'}
                  onPress={onTogglePlay}>
                  <Icon name={paused ? 'play' : 'pause'} size={22} color={OVER.black} />
                </Pressable>
                <Pressable
                  style={styles.transportButton}
                  accessibilityLabel="Maju 10 detik"
                  hitSlop={6}
                  onPress={() => onSkip(10)}>
                  <Icon set="mi" name="forward-10" size={26} color={OVER.white} />
                </Pressable>
              </View>

              <Txt kind="caption" weight={700} color={OVER.white} style={styles.time}>
                {clock(currentTime)}
              </Txt>
              <View ref={barRef} collapsable={false} style={styles.seekHit} {...barHandlers}>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${percent}%` }]} />
                  <View
                    style={[styles.thumb, isSeeking && styles.thumbActive, { left: `${percent}%` }]}
                  />
                </View>
              </View>
              <Txt kind="caption" weight={700} color={OVER.dim} style={styles.time}>
                {clock(duration)}
              </Txt>
            </View>
          </Animated.View>
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  thinLine: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: OVER.hair,
    zIndex: 290,
  },
  thinFill: { height: '100%', backgroundColor: OVER.white },
  exit: { position: 'absolute', top: 18, left: 44, zIndex: 280 },
  glass: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: OVER.chip,
    borderWidth: 1,
    borderColor: OVER.hair,
  },
  panelWrap: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 44,
    paddingBottom: 26,
    paddingTop: 48,
    zIndex: 300,
  },
  panel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingLeft: 10,
    paddingRight: 18,
    borderRadius: 34,
    backgroundColor: OVER.chip,
    borderWidth: 1,
    borderColor: OVER.hair,
  },
  transport: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  transportButton: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  play: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: OVER.white,
  },
  time: { minWidth: 44, textAlign: 'center', fontVariant: ['tabular-nums'] },
  // The hit area is taller than the track so the thick bar is easy to grab; its
  // side margin leaves room for the round thumb at both ends.
  seekHit: { flex: 1, height: 44, marginHorizontal: 9, justifyContent: 'center' },
  track: {
    width: '100%',
    height: 8,
    borderRadius: 4,
    backgroundColor: OVER.faint,
    justifyContent: 'center',
  },
  fill: { height: '100%', borderRadius: 4, backgroundColor: OVER.white },
  thumb: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    marginLeft: -9,
    backgroundColor: OVER.white,
    elevation: 4,
  },
  thumbActive: { width: 24, height: 24, borderRadius: 12, marginLeft: -12 },
});
