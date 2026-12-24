import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import Icon from './Icon';
import Txt from './Txt';
import { useTheme } from './theme';
import { OVER, RADIUS, SIZE, SPACE } from './tokens';

/** Tombol utama (merah) atau biasa (abu-abu). */
export function Button({ title, onPress, plain, disabled, style }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: plain ? c.input : c.accent, opacity: pressed || disabled ? 0.6 : 1 },
        style,
      ]}>
      <Txt weight={600} color={plain ? 'text' : OVER.white}>
        {title}
      </Txt>
    </Pressable>
  );
}

/** Keadaan kosong, memuat, atau gagal: ikon, judul, keterangan, dan paling banyak satu tombol. */
export default function Empty({ icon, set, title, text, action, onAction, loading }) {
  const { c } = useTheme();
  return (
    <View style={styles.wrap}>
      {loading ? (
        <ActivityIndicator size="large" color={c.muted} />
      ) : (
        icon && <Icon set={set} name={icon} size={56} color="muted" />
      )}
      {title && (
        <Txt kind="title" style={styles.center}>
          {title}
        </Txt>
      )}
      {text && (
        <Txt color="muted" weight={400} style={styles.center}>
          {text}
        </Txt>
      )}
      {action && <Button title={action} onPress={onAction} style={styles.action} />}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    minHeight: 260,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    gap: SPACE.m,
  },
  center: { textAlign: 'center' },
  action: { marginTop: SPACE.s, minWidth: 180 },
  button: {
    minHeight: SIZE.touch,
    borderRadius: RADIUS.m,
    paddingHorizontal: SPACE.l,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
