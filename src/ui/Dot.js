import { StyleSheet, View } from 'react-native';

import { useTheme } from './theme';

/** Titik merah kecil di kanan atas pembungkusnya. `size` 8 (navigasi) atau 7 (tab atas). */
export default function Dot({ show, size = 8, style }) {
  const { c } = useTheme();
  if (!show) return null;
  return (
    <View
      testID="dot"
      pointerEvents="none"
      style={[
        styles.dot,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: c.accent },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({ dot: { position: 'absolute', top: -2, right: -6 } });
