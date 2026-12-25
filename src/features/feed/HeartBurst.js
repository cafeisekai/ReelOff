import { useRef, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';

import Icon from '../../ui/Icon';
import { OVER } from '../../ui/tokens';

/** Hati yang muncul di titik ketuk dua kali. Kembalikan [burst(x, y), elemen]. */
export function useHeartBurst() {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const scale = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  const burst = (x, y) => {
    setPos({ x, y });
    scale.setValue(0);
    opacity.setValue(1);
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, friction: 4, tension: 80, useNativeDriver: true }),
      Animated.sequence([
        Animated.delay(400),
        Animated.timing(opacity, { toValue: 0, duration: 300, useNativeDriver: true }),
      ]),
    ]).start();
  };

  const heart = (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.heart,
        { left: pos.x - 45, top: pos.y - 45, opacity, transform: [{ scale }] },
      ]}>
      <Icon name="heart-isi" size={90} color={OVER.liked} />
    </Animated.View>
  );
  return [burst, heart];
}

const styles = StyleSheet.create({
  heart: {
    position: 'absolute',
    width: 90,
    height: 90,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 200,
  },
});
