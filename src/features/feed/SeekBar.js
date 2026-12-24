import * as Haptics from 'expo-haptics';
import { useRef } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';

import { seekTarget } from './feedMath';
import { SEEK_HIT, SHADOW } from './layout';
import { clock } from '../../data/items';
import Txt from '../../ui/Txt';
import { OVER, SPACE } from '../../ui/tokens';

const INSET = SPACE.m; // jarak tepi batang saat disentuh

/** Jam besar "00:18 / 00:41" selama seek. */
export function SeekClock({ target, duration, style }) {
  return (
    <View style={[styles.clock, style]} pointerEvents="none" testID="seek-clock">
      <Txt kind="clock" color={OVER.white} style={SHADOW}>
        {clock(target)}
      </Txt>
      <Txt kind="title" color={OVER.dim} style={SHADOW}>
        /
      </Txt>
      <Txt kind="clock" color={OVER.dim} style={SHADOW}>
        {clock(duration)}
      </Txt>
    </View>
  );
}

/**
 * Garis seek di tepi bawah. Tipis saat memutar, menjadi batang dengan pegangan saat disentuh.
 * Posisi video baru diterapkan saat jari dilepas. Sentuhan yang ternyata geser ke atas-bawah
 * diserahkan ke feed.
 */
export default function SeekBar({ player, duration, currentTime, scrub, setScrub, onLockChange }) {
  const box = useRef(null);
  // PanResponder dibuat sekali: nilai terbaru dibaca lewat ref.
  const latest = useRef({});
  latest.current = { player, duration, setScrub, onLockChange };
  const drag = useRef({ px: 0, width: 0, x: 0, target: 0, resume: false, locked: false });

  const finish = (apply) => {
    const d = drag.current;
    const { player: p, setScrub: set, onLockChange: lock } = latest.current;
    if (apply) p.currentTime = d.target;
    set(null);
    lock?.(false);
    d.locked = false;
    if (d.resume) p.play();
  };

  const move = (pageX) => {
    const d = drag.current;
    d.target = seekTarget(pageX - d.px, d.width, INSET, latest.current.duration);
    latest.current.setScrub({ target: d.target });
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.duration > 0,
      // Geser tegak boleh diambil feed selama belum jelas mendatar.
      onShouldBlockNativeResponder: () => false,
      onPanResponderTerminationRequest: () => !drag.current.locked,
      onPanResponderGrant: (e) => {
        const d = drag.current;
        const { player: p } = latest.current;
        d.x = e.nativeEvent.pageX;
        d.target = p.currentTime || 0;
        d.resume = p.playing;
        if (p.playing) p.pause();
        latest.current.setScrub({ target: d.target });
        box.current?.measure((x, y, w, h, px) => {
          d.px = px;
          d.width = w;
          move(d.x);
        });
      },
      onPanResponderMove: (e, g) => {
        const d = drag.current;
        if (!d.locked && Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy)) {
          d.locked = true;
          latest.current.onLockChange?.(true);
          Haptics.selectionAsync();
        }
        if (d.width) move(e.nativeEvent.pageX);
      },
      onPanResponderRelease: (e, g) => {
        const vertical = !drag.current.locked && Math.abs(g.dy) > 10;
        if (!vertical && drag.current.width) move(e.nativeEvent.pageX);
        finish(!vertical && drag.current.width > 0);
      },
      onPanResponderTerminate: () => finish(false),
    })
  ).current;

  const at = scrub ? scrub.target : currentTime;
  const percent = duration > 0 ? Math.min(100, (at / duration) * 100) : 0;

  return (
    <View
      ref={box}
      testID="seek"
      accessibilityRole="adjustable"
      accessibilityLabel="Posisi video"
      collapsable={false}
      style={[styles.hit, scrub && styles.hitActive]}
      {...pan.panHandlers}>
      <View style={[styles.track, scrub && styles.trackActive]} pointerEvents="none">
        <View style={[styles.fill, scrub && styles.round, { width: `${percent}%` }]} />
        {scrub && <View style={[styles.thumb, { left: `${percent}%` }]} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hit: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: SEEK_HIT,
    justifyContent: 'flex-end',
    zIndex: 300,
  },
  hitActive: { paddingHorizontal: INSET, paddingBottom: SPACE.s },
  track: { height: 2, backgroundColor: OVER.hair, justifyContent: 'center' },
  trackActive: { height: 10, borderRadius: 5, backgroundColor: OVER.faint },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: OVER.white },
  round: { borderRadius: 5 },
  thumb: {
    position: 'absolute',
    width: 12,
    height: 16,
    marginLeft: -6,
    borderRadius: 6,
    backgroundColor: OVER.white,
  },
  clock: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.m,
    zIndex: 300,
  },
});
