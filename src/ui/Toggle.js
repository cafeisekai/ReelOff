import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { useTheme } from './theme';
import { OVER } from './tokens';

const WIDTH = 46;
const HEIGHT = 28;
const KNOB = 22;
const GAP = (HEIGHT - KNOB) / 2;

/** Gambar sakelar. Ketukannya ditangani baris yang memuatnya. */
export default function Toggle({ value }) {
  const { c } = useTheme();
  const at = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(at, { toValue: value ? 1 : 0, duration: 160, useNativeDriver: true }).start();
  }, [value, at]);

  return (
    <View pointerEvents="none" style={[styles.track, { backgroundColor: c.line }]}>
      <Animated.View style={[styles.on, { backgroundColor: c.on, opacity: at }]} />
      <Animated.View
        style={[
          styles.knob,
          {
            transform: [
              {
                translateX: at.interpolate({
                  inputRange: [0, 1],
                  outputRange: [GAP, WIDTH - KNOB - GAP],
                }),
              },
            ],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { width: WIDTH, height: HEIGHT, borderRadius: HEIGHT / 2, overflow: 'hidden' },
  on: StyleSheet.absoluteFillObject,
  knob: {
    position: 'absolute',
    top: GAP,
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: OVER.white,
  },
});
