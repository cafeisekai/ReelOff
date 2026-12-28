import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRef } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View } from 'react-native';

import { seekTarget } from './feedMath';
import { SPEEDS, speedLabel } from './fullscreenMath';
import { SHADOW } from './layout';
import { clock, displayName } from '../../data/items';
import { partLabel } from '../../data/playlist';
import Icon from '../../ui/Icon';
import Txt from '../../ui/Txt';
import { OVER, RADIUS, SIZE, SPACE } from '../../ui/tokens';

export const EDGE = 44; // jauh dari lubang kamera dan sudut layar
const KNOB = 16;

export function Control({ icon, label, size = 26, onPress, style }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [styles.control, style, pressed && styles.pressed]}>
      <Icon name={icon} size={size} color={OVER.white} style={SHADOW} />
    </Pressable>
  );
}

/** Bilah posisi: menampilkan tujuannya selama digeser, dan baru diterapkan saat dilepas. */
function SeekLine({ duration, at, scrubbing, onScrub, onSeek }) {
  const box = useRef(null);
  const drag = useRef({ px: 0, width: 0, target: 0 });
  const latest = useRef(null);
  latest.current = { duration, onScrub, onSeek };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.duration > 0,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const { pageX } = e.nativeEvent;
        drag.current.width = 0;
        box.current?.measure((x, y, w, h, px) => {
          Object.assign(drag.current, { px, width: w });
          move(pageX);
        });
      },
      onPanResponderMove: (e) => move(e.nativeEvent.pageX),
      onPanResponderRelease: () => {
        latest.current.onScrub(null);
        if (drag.current.width) latest.current.onSeek(drag.current.target);
      },
      onPanResponderTerminate: () => latest.current.onScrub(null),
    })
  ).current;

  function move(pageX) {
    const d = drag.current;
    if (!d.width) return;
    d.target = seekTarget(pageX - d.px, d.width, 0, latest.current.duration);
    latest.current.onScrub(d.target);
  }

  const percent = duration > 0 ? Math.min(100, (at / duration) * 100) : 0;
  return (
    <View
      ref={box}
      collapsable={false}
      testID="fs-seek"
      accessibilityRole="adjustable"
      accessibilityLabel="Posisi video"
      style={styles.seek}
      {...pan.panHandlers}>
      <View style={[styles.track, scrubbing && styles.trackActive]} pointerEvents="none">
        <View style={[styles.fill, { width: `${percent}%` }]} />
        <View style={[styles.knob, scrubbing && styles.knobActive, { left: `${percent}%` }]} />
      </View>
    </View>
  );
}

/** Tumpukan thumbnail daftar putar. */
function PlaylistStack({ item, index, count, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Daftar putar"
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.stack, pressed && styles.pressed]}>
      <View style={[styles.sheetBack, styles.sheetFar]} />
      <View style={styles.sheetBack} />
      <View style={styles.sheetFront}>
        <Image
          source={{ uri: item.thumbUri || item.posterUri }}
          contentFit="cover"
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.count}>
          <Icon name="list-video" size={12} color={OVER.white} />
          <Txt kind="nav" weight={700} color={OVER.white}>
            {index + 1}/{count}
          </Txt>
        </View>
      </View>
    </Pressable>
  );
}

/** Kontrol layar penuh: bilah atas (kembali, judul, menu) dan bawah (posisi, kunci, putar, daftar). */
export default function FullscreenControls({
  opacity,
  shown,
  item,
  parts,
  index,
  paused,
  duration,
  at,
  scrubbing,
  onExit,
  onMenu,
  onLock,
  onTogglePlay,
  onPrev,
  onNext,
  onList,
  onScrub,
  onSeek,
}) {
  return (
    <Animated.View
      testID="fs-kontrol"
      style={[styles.layer, { opacity }]}
      pointerEvents={shown ? 'box-none' : 'none'}>
      <LinearGradient
        colors={[OVER.shade1, OVER.shade0]}
        style={[styles.shade, styles.shadeTop]}
        pointerEvents="none"
      />
      <LinearGradient
        colors={[OVER.shade0, OVER.shade1]}
        style={[styles.shade, styles.shadeBottom]}
        pointerEvents="none"
      />

      <View style={styles.top} pointerEvents="box-none">
        <Control icon="arrow-left" label="Kembali" onPress={onExit} />
        <View style={styles.title} pointerEvents="none">
          <Txt kind="title" color={OVER.white} numberOfLines={1} style={SHADOW}>
            {displayName(item)}
          </Txt>
          {parts.length > 1 && item.partNo != null && (
            <Txt kind="caption" color={OVER.dim} style={SHADOW}>
              {partLabel(item)}
            </Txt>
          )}
        </View>
        <Control icon="ellipsis-vertical" label="Pintasan" onPress={onMenu} />
      </View>

      <View style={styles.bottom} pointerEvents="box-none">
        <View style={styles.row}>
          <Txt kind="caption" weight={600} color={OVER.white} style={[styles.time, SHADOW]}>
            {clock(at)}
          </Txt>
          <SeekLine
            duration={duration}
            at={at}
            scrubbing={scrubbing}
            onScrub={onScrub}
            onSeek={onSeek}
          />
          <Txt kind="caption" weight={600} color={OVER.dim} style={[styles.time, SHADOW]}>
            {clock(duration)}
          </Txt>
        </View>
        <View style={styles.row} pointerEvents="box-none">
          <View style={styles.side}>
            <Control icon="lock-open" label="Kunci layar" size={24} onPress={onLock} />
          </View>
          <View style={styles.transport} pointerEvents="box-none">
            {/* Tempat tombolnya tetap, supaya tombol putar selalu di tengah. */}
            <View style={styles.slot}>
              {onPrev && <Control icon="skip-back-isi" label="Sebelumnya" onPress={onPrev} />}
            </View>
            <Control
              icon={paused ? 'play-isi' : 'pause-isi'}
              label={paused ? 'Putar' : 'Jeda'}
              size={40}
              style={styles.play}
              onPress={onTogglePlay}
            />
            <View style={styles.slot}>
              {onNext && <Control icon="skip-forward-isi" label="Berikutnya" onPress={onNext} />}
            </View>
          </View>
          <View style={[styles.side, styles.end]}>
            {parts.length > 1 && (
              <PlaylistStack item={item} index={index} count={parts.length} onPress={onList} />
            )}
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

/** Pembantu saat layar ditahan: semua kecepatan dan yang sedang dipakai. */
export function SpeedGuide({ index }) {
  const last = SPEEDS.length - 1;
  return (
    <View style={styles.guide} pointerEvents="none" testID="fs-kecepatan">
      <View style={styles.guideLine}>
        <View style={styles.guideTrack} />
        {SPEEDS.map((speed, i) => {
          const on = i === index;
          return (
            <View key={speed} style={[styles.stop, { left: `${(i / last) * 100}%` }]}>
              <Txt
                kind="caption"
                weight={on ? 700 : 500}
                color={on ? 'accent' : OVER.white}
                numberOfLines={1}
                style={styles.stopText}>
                {speedLabel(speed)}
              </Txt>
              <View style={styles.dotBox}>
                <View style={[styles.dot, on && styles.dotOn]} />
              </View>
            </View>
          );
        })}
      </View>
      <View style={styles.guideNow}>
        <Icon name="gauge" size={18} color={OVER.white} />
        <Txt weight={600} color={OVER.white}>
          Kecepatan {speedLabel(SPEEDS[index])}
        </Txt>
      </View>
    </View>
  );
}

const STACK_W = 72;
const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFillObject, zIndex: 280 },
  shade: { position: 'absolute', left: 0, right: 0 },
  shadeTop: { top: 0, height: 110 },
  shadeBottom: { bottom: 0, height: 170 },
  control: {
    width: SIZE.touch,
    height: SIZE.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
  top: {
    position: 'absolute',
    top: SPACE.m,
    left: EDGE - SPACE.s,
    right: EDGE - SPACE.s,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.s,
  },
  title: { flex: 1 },
  bottom: { position: 'absolute', left: EDGE, right: EDGE, bottom: SPACE.m },
  row: { flexDirection: 'row', alignItems: 'center' },
  time: { minWidth: 52, textAlign: 'center', fontVariant: ['tabular-nums'] },
  seek: { flex: 1, height: 36, marginHorizontal: SPACE.m, justifyContent: 'center' },
  track: { height: 4, borderRadius: 2, backgroundColor: OVER.faint, justifyContent: 'center' },
  trackActive: { height: 8, borderRadius: 4 },
  fill: { height: '100%', borderRadius: 4, backgroundColor: OVER.white },
  knob: {
    position: 'absolute',
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    marginLeft: -KNOB / 2,
    backgroundColor: OVER.white,
  },
  knobActive: { transform: [{ scale: 1.4 }] },
  side: { width: 104, minHeight: 56, justifyContent: 'center' },
  end: { alignItems: 'flex-end' },
  transport: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.xl,
  },
  slot: { width: SIZE.touch, height: SIZE.touch },
  play: { width: 56, height: 56 },
  stack: { width: STACK_W, height: 50, justifyContent: 'flex-end', alignItems: 'center' },
  sheetBack: {
    position: 'absolute',
    top: 3,
    width: STACK_W - 10,
    height: 20,
    borderRadius: RADIUS.s,
    backgroundColor: OVER.dim,
  },
  sheetFar: { top: 0, width: STACK_W - 20, backgroundColor: OVER.faint },
  sheetFront: {
    width: STACK_W,
    height: 43,
    borderRadius: RADIUS.s,
    borderWidth: 1,
    borderColor: OVER.white,
    overflow: 'hidden',
    backgroundColor: OVER.black,
    justifyContent: 'flex-end',
  },
  count: {
    height: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.xs,
    backgroundColor: OVER.scrim,
  },
  guide: {
    position: 'absolute',
    top: SPACE.xl,
    alignSelf: 'center',
    width: 440,
    maxWidth: '86%',
    paddingHorizontal: 40,
    paddingTop: SPACE.m,
    paddingBottom: SPACE.m,
    gap: SPACE.s,
    borderRadius: 44,
    backgroundColor: OVER.chip,
    zIndex: 320,
  },
  guideLine: { height: 40 },
  guideTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 8,
    height: 4,
    borderRadius: 2,
    backgroundColor: OVER.faint,
  },
  stop: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 52,
    marginLeft: -26,
    alignItems: 'center',
  },
  stopText: { fontVariant: ['tabular-nums'] },
  dotBox: { position: 'absolute', bottom: 0, height: 20, justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: OVER.white },
  dotOn: { width: 16, height: 16, borderRadius: 8, backgroundColor: OVER.liked },
  guideNow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.s,
  },
});
