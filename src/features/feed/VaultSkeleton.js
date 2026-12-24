import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { OVER, SIZE, SPACE } from '../../ui/tokens';

/** Bayangan halaman feed selama pemutar dilepas. */
export default function VaultSkeleton() {
  const pulse = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1000, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.4, duration: 1000, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.rail, { opacity: pulse }]}>
        {[0, 1, 2, 3, 4].map((i) => (
          <View key={i} style={styles.dot} />
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { ...StyleSheet.absoluteFillObject, backgroundColor: OVER.black },
  rail: { position: 'absolute', right: SPACE.m, bottom: 40, gap: SPACE.l },
  dot: {
    width: SIZE.avatar - SPACE.s,
    height: SIZE.avatar - SPACE.s,
    borderRadius: SIZE.avatar / 2,
    backgroundColor: OVER.hair,
  },
});
