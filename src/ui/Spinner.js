import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';

import { useTheme } from './theme';

/** Lingkaran memuat milik ReelOFF. `size` dalam dp; `color` bawaannya abu-abu tema. */
export default function Spinner({ size = 22, color, style }) {
  const { c } = useTheme();
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(turn, {
        toValue: 1,
        duration: 800,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [turn]);

  const tint = color || c.muted;
  return (
    <Animated.View
      accessibilityRole="progressbar"
      accessibilityLabel="Memuat"
      style={[
        styles.ring,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: Math.max(2, size / 11),
          borderTopColor: tint,
          borderRightColor: tint,
        },
        {
          transform: [
            { rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) },
          ],
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  ring: { borderColor: 'transparent', alignSelf: 'center' },
});
