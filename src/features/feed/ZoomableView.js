import { useEffect, useImperativeHandle, useRef } from 'react';
import { Animated, PanResponder, PixelRatio, StyleSheet, View } from 'react-native';

import { QUICK_ZOOM, alignToPixel, fitScale, focusOn, snapToPixel, zoomLimit } from './zoomMath';

const MIN_SCALE = 0.75; // a little rubber band below 1; it springs back on release
const ZOOMED = 1.05; // above this the picture counts as zoomed in

const clampTo = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const distance = (t) => Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
const middle = (t) => ({ x: (t[0].pageX + t[1].pageX) / 2, y: (t[0].pageY + t[1].pageY) / 2 });

/**
 * Pinch to zoom and drag to move around, for one picture. The zoom follows the fingers (the
 * point under them stays under them), is limited to the picture's edges, can go in as far
 * as the picture's own pixels (see zoomLimit; `natural` is its size in pixels), and a pinch that
 * ends out of range springs back. No native gesture library is needed.
 *
 * While a pinch is going on or the picture is zoomed in, `onLockChange(true)` tells the
 * parents (the carousel, the vertical feed) to stop scrolling, so dragging moves the
 * picture instead of the page; it reports false again when the picture is back to normal.
 * `resetKey` changing (a new page, the item leaving the screen) puts it back to normal.
 * Taps still reach the children: only two-finger gestures, and one-finger drags while
 * zoomed, are taken over.
 *
 * `exact` = `natural` is the real file on screen: zooming then stops at 150%, and near 1:1
 * the picture is lined up with the pixels of the screen. `onZoom(percent, zoomed)` reports the
 * zoom while it changes (100 = 1:1). The ref offers zoomTo(scale), zoomTo('pixel')
 * for 1:1, and quick(pageX, pageY) for a double tap: 75% closer at that point, or back to normal from
 * any zoom.
 */
export default function ZoomableView({
  ref,
  children,
  onLockChange,
  onScale,
  resetKey,
  style,
  natural,
  cover,
  exact,
  onZoom,
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const tx = useRef(new Animated.Value(0)).current;
  const ty = useRef(new Animated.Value(0)).current;
  const box = useRef(null);
  const st = useRef({
    s: 1,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    ox: 0,
    oy: 0,
    measured: false,
    mode: 0,
    base: null,
    locked: false,
  }).current;
  const lockCb = useRef(onLockChange);
  lockCb.current = onLockChange;
  const latest = useRef(null);
  latest.current = { natural, cover, exact, onZoom };
  const scaleCb = useRef(onScale);
  scaleCb.current = onScale;

  const lock = (value) => {
    if (st.locked === value) return;
    st.locked = value;
    lockCb.current?.(value);
  };

  const fit = () => {
    const { natural: n, cover: full } = latest.current;
    return fitScale(n?.w, n?.h, st.w, st.h, PixelRatio.get(), full);
  };
  const report = () => latest.current.onZoom?.(Math.round(st.s * fit() * 100), st.s > ZOOMED);

  const measure = (then) =>
    box.current?.measureInWindow((x, y, w, h) => {
      st.ox = x + w / 2;
      st.oy = y + h / 2;
      st.w = w;
      st.h = h;
      st.measured = true;
      then?.();
    });

  const apply = (s, x, y) => {
    st.s = s;
    st.x = x;
    st.y = y;
    report();
    scale.setValue(s);
    tx.setValue(x);
    ty.setValue(y);
  };

  // Keeps the picture's edges from moving inside the frame.
  const limit = (s, x, y) => {
    const sc = Math.max(1, s);
    const mx = (st.w * (sc - 1)) / 2;
    const my = (st.h * (sc - 1)) / 2;
    return [clampTo(x, -mx, mx), clampTo(y, -my, my)];
  };

  const rebase = (touches) => {
    const two = touches.length >= 2;
    st.mode = two ? 2 : 1;
    st.base = {
      s: st.s,
      x: st.x,
      y: st.y,
      d: two ? distance(touches) : 0,
      c: two ? middle(touches) : { x: touches[0].pageX, y: touches[0].pageY },
    };
  };

  const animate = (s, x, y, duration) => {
    st.s = s;
    st.x = x;
    st.y = y;
    report();
    const to = (value, toValue) =>
      Animated.timing(value, { toValue, duration, useNativeDriver: true });
    Animated.parallel([to(scale, s), to(tx, x), to(ty, y)]).start();
  };

  // Hampir 1:1 menjadi 1:1 tepat, dengan tepi gambar di batas piksel layar.
  const toPixel = (s, x, y) => {
    const f = fit();
    if (!latest.current.exact || !(f > 0)) return [s, x, y];
    const sc = snapToPixel(s, f);
    if (sc !== 1 / f) return [s, x, y];
    const d = PixelRatio.get();
    const { w, h } = latest.current.natural;
    const [lx, ly] = limit(sc, (x * sc) / s, (y * sc) / s);
    return [sc, alignToPixel(lx, st.ox, w / d, d), alignToPixel(ly, st.oy, h / d, d)];
  };

  useImperativeHandle(ref, () => ({
    zoomTo: (target) =>
      measure(() => {
        const f = fit();
        const s = target === 'pixel' ? (f > 0 ? 1 / f : 1) : target;
        if (s <= ZOOMED) animate(1, 0, 0, 220);
        else animate(...toPixel(s, ...limit(s, (st.x * s) / st.s, (st.y * s) / st.s)), 260);
        lock(s > ZOOMED);
      }),
    quick: (pageX, pageY) =>
      measure(() => {
        const out = st.s > ZOOMED;
        const s = out ? 1 : QUICK_ZOOM;
        const x = pageX - st.ox + st.w / 2;
        const y = pageY - st.oy + st.h / 2;
        animate(s, ...limit(s, focusOn(x, st.w, s), focusOn(y, st.h, s)), 220);
        lock(!out);
        scaleCb.current?.(s);
      }),
  }));

  const settle = () => {
    scaleCb.current?.(st.s);
    if (st.s <= ZOOMED) {
      st.s = 1;
      st.x = 0;
      st.y = 0;
      Animated.parallel([
        Animated.spring(scale, { toValue: 1, useNativeDriver: true, bounciness: 0 }),
        Animated.timing(tx, { toValue: 0, duration: 140, useNativeDriver: true }),
        Animated.timing(ty, { toValue: 0, duration: 140, useNativeDriver: true }),
      ]).start();
      report();
      lock(false);
    } else {
      const [s, x, y] = toPixel(st.s, st.x, st.y);
      if (s !== st.s || x !== st.x || y !== st.y) animate(s, x, y, 90);
      lock(true);
    }
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onStartShouldSetPanResponderCapture: (e) => e.nativeEvent.touches.length >= 2,
      onMoveShouldSetPanResponder: (e, g) =>
        e.nativeEvent.touches.length >= 2 ||
        (st.s > ZOOMED && (Math.abs(g.dx) > 3 || Math.abs(g.dy) > 3)),
      // Once zoomed in, dragging moves the picture even where a child (the video's swipe to
      // seek, for one) would claim it: so the capture phase takes it, not only the bubble.
      onMoveShouldSetPanResponderCapture: (e, g) =>
        e.nativeEvent.touches.length >= 2 ||
        (st.s > ZOOMED && (Math.abs(g.dx) > 3 || Math.abs(g.dy) > 3)),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        scale.stopAnimation();
        tx.stopAnimation();
        ty.stopAnimation();
        rebase(e.nativeEvent.touches);
        if (e.nativeEvent.touches.length >= 2) lock(true);
        measure();
      },
      onPanResponderMove: (e) => {
        const t = e.nativeEvent.touches;
        if (!t.length) return;
        const mode = t.length >= 2 ? 2 : 1;
        if (mode !== st.mode) rebase(t);
        const b = st.base;
        if (mode === 2) {
          if (!st.measured || b.d < 1) return;
          // How far to zoom depends on the picture: far enough to reach its real pixels.
          const max = zoomLimit(fit(), latest.current.exact);
          const s = clampTo((b.s * distance(t)) / b.d, MIN_SCALE, max);
          // The point of the picture that was under the fingers stays under them.
          const fx = (b.c.x - st.ox - b.x) / b.s;
          const fy = (b.c.y - st.oy - b.y) / b.s;
          const c = middle(t);
          const [x, y] = limit(s, c.x - st.ox - s * fx, c.y - st.oy - s * fy);
          apply(s, x, y);
        } else if (st.s > ZOOMED) {
          const [x, y] = limit(st.s, b.x + (t[0].pageX - b.c.x), b.y + (t[0].pageY - b.c.y));
          apply(st.s, x, y);
        }
      },
      onPanResponderRelease: settle,
      onPanResponderTerminate: settle,
    })
  ).current;

  // Back to normal when the page changes or the item leaves the screen.
  useEffect(() => {
    if (st.s !== 1 || st.x !== 0 || st.y !== 0) apply(1, 0, 0);
    lock(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  // Batas dan persennya berganti begitu versi asli tampil.
  useEffect(() => {
    measure(report);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [natural?.w, natural?.h, cover, exact]);

  return (
    <View
      ref={box}
      collapsable={false}
      style={[styles.fill, style]}
      onTouchStart={(e) => {
        // The second finger going down locks the parents before any movement.
        if (e.nativeEvent.touches.length >= 2) lock(true);
      }}
      {...pan.panHandlers}>
      <Animated.View
        style={[styles.fill, { transform: [{ translateX: tx }, { translateY: ty }, { scale }] }]}>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
