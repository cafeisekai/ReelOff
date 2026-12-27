import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Txt from './Txt';
import { OVER, RADIUS, SIZE, SPACE } from './tokens';

let current = null; // { id, message }
let timer = null;
const listeners = new Set();
const set = (value) => {
  current = value;
  listeners.forEach((l) => l());
};
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Pesan singkat di bawah layar, dengan gaya ReelOFF. */
export function toast(message, long = false) {
  clearTimeout(timer);
  set({ id: (current?.id || 0) + 1, message });
  timer = setTimeout(() => set(null), long ? 3500 : 2000);
}

/**
 * Tempat pesan tampil. Dipasang di kerangka dan di setiap Modal, karena Modal Android selalu berada
 * di atas isi aplikasi.
 */
export function ToastHost() {
  const { bottom } = useSafeAreaInsets();
  const item = useSyncExternalStore(subscribe, () => current);
  const last = useRef(null);
  if (item) last.current = item;
  const shown = useRef(new Animated.Value(0)).current;
  const id = item?.id;
  useEffect(() => {
    Animated.timing(shown, { toValue: id ? 1 : 0, duration: 160, useNativeDriver: true }).start();
  }, [id, shown]);

  if (!last.current) return null;
  return (
    <View pointerEvents="none" style={[styles.wrap, { bottom: bottom + SIZE.nav + SPACE.l }]}>
      <Animated.View
        accessibilityLiveRegion="polite"
        style={[
          styles.box,
          {
            opacity: shown,
            transform: [
              { translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) },
            ],
          },
        ]}>
        <Txt color={OVER.white} style={styles.text}>
          {last.current.message}
        </Txt>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: SPACE.xl,
    right: SPACE.xl,
    alignItems: 'center',
    zIndex: 1000,
  },
  box: {
    backgroundColor: OVER.toast,
    borderRadius: RADIUS.m,
    paddingHorizontal: SPACE.l,
    paddingVertical: SPACE.m,
  },
  text: { textAlign: 'center' },
});
