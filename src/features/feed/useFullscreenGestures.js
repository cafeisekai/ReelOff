import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { PanResponder } from 'react-native';

import { cmWidth, holdMove, holdStart, swipeTarget } from './fullscreenMath';
import Files from '../../data/files';

const HOLD_MS = 1200;
const TAP_MS = 600;
const SLOP = 12;

/**
 * Gestur layar penuh. Ketuk = kontrol tampil atau sembunyi (tidak pernah menjeda), geser mendatar =
 * seek 10 detik per cm, tahan 1,2 detik di sisi kanan atau kiri = percepat atau perlambat; selama
 * ditahan, geser jari memilih kecepatan lain.
 */
export function useFullscreenGestures(options) {
  // PanResponder dibuat sekali: nilai terbaru dibaca lewat ref.
  // { player, duration, width, fast, onTap, onHold(index | null), onScrub(target | null), onSeek }
  const latest = useRef(options);
  latest.current = options;
  const timer = useRef(null);
  const g = useRef({ mode: 'none', at: 0, x: 0, from: 0, target: 0, start: 0, index: 0, dx: 0 });

  useEffect(() => () => clearTimeout(timer.current), []);

  return useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        const s = g.current;
        Object.assign(s, { mode: 'wait', at: Date.now(), x: e.nativeEvent.pageX, dx: 0 });
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          const { player, width, fast, onHold } = latest.current;
          if (s.mode !== 'wait' || !player.playing) return;
          s.mode = 'speed';
          s.from = s.dx;
          s.start = holdStart(s.x, width, fast);
          s.index = s.start;
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          onHold(s.index);
        }, HOLD_MS);
      },
      onPanResponderMove: (_, move) => {
        const s = g.current;
        const { player, duration, onHold, onScrub } = latest.current;
        s.dx = move.dx;
        if (s.mode === 'wait' && Math.hypot(move.dx, move.dy) > SLOP) {
          clearTimeout(timer.current);
          const sideways = Math.abs(move.dx) > Math.abs(move.dy) * 1.5;
          s.mode = sideways && duration > 0 ? 'seek' : 'none';
          s.from = move.dx; // mulai dari sini, supaya posisinya tidak melompat
          s.start = player.currentTime || 0;
          if (s.mode === 'seek') Haptics.selectionAsync();
        }
        if (s.mode === 'seek') {
          const cm = cmWidth(Files?.dpPerCm?.());
          s.target = swipeTarget(s.start, move.dx - s.from, cm, duration);
          onScrub(s.target);
        } else if (s.mode === 'speed') {
          const index = holdMove(s.start, move.dx - s.from);
          if (index === s.index) return;
          s.index = index;
          Haptics.selectionAsync();
          onHold(index);
        }
      },
      // Cubitan dan geseran gambar yang diperbesar boleh mengambil alih (ZoomableView).
      onPanResponderTerminationRequest: () => ['wait', 'none'].includes(g.current.mode),
      onPanResponderRelease: () => finish(true),
      onPanResponderTerminate: () => finish(false),
    })
  ).current.panHandlers;

  function finish(done) {
    const s = g.current;
    const { mode } = s;
    const { onTap, onHold, onScrub, onSeek } = latest.current;
    clearTimeout(timer.current);
    s.mode = 'none';
    if (mode === 'speed') onHold(null);
    else if (mode === 'seek') {
      onScrub(null);
      if (done) onSeek(s.target);
    } else if (mode === 'wait' && done && Date.now() - s.at < TAP_MS) onTap();
  }
}
