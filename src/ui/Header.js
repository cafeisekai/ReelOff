import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Icon from './Icon';
import Txt from './Txt';
import { SIZE, SPACE } from './tokens';

/** Tombol ikon dengan area sentuh minimal 44 dp. */
export function IconButton({ icon, set, size = 24, color, onPress, label, style, disabled }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, (pressed || disabled) && styles.pressed, style]}>
      <Icon set={set} name={icon} size={size} color={color} />
    </Pressable>
  );
}

/** Bilah atas layar tumpukan: panah kembali, judul di tengah, tombol di kanan. */
export default function Header({ title, onBack, right }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: top }}>
      <View style={styles.row}>
        <View style={styles.side}>
          {onBack && <IconButton icon="arrow-back" label="Kembali" onPress={onBack} />}
        </View>
        <Txt kind="title" numberOfLines={1} style={styles.title}>
          {title}
        </Txt>
        <View style={[styles.side, styles.right]}>{right}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  button: { width: SIZE.touch, height: SIZE.touch, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.5 },
  row: {
    height: SIZE.topBar,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.xs,
  },
  side: { minWidth: SIZE.touch * 2, flexDirection: 'row' },
  right: { justifyContent: 'flex-end' },
  title: { flex: 1, textAlign: 'center' },
});
