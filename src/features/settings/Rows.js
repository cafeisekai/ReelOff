import { Pressable, StyleSheet, Switch, View } from 'react-native';

import Icon from '../../ui/Icon';
import Txt from '../../ui/Txt';
import { useTheme } from '../../ui/theme';
import { OVER, RADIUS, SPACE } from '../../ui/tokens';

/** Judul kelompok dan kartunya. */
export function Group({ title, children }) {
  const { c } = useTheme();
  return (
    <View>
      <Txt kind="caption" weight={600} color="muted" style={styles.label}>
        {title}
      </Txt>
      <View style={[styles.card, { backgroundColor: c.card }]}>{children}</View>
    </View>
  );
}

/**
 * Satu baris: ikon abu-abu, judul (dan keterangan), nilai, panah. `toggle` (boolean) mengganti
 * nilai dan panah dengan sakelar.
 */
export function Row({ icon, title, sub, value, active, toggle, onPress, onLongPress, disabled }) {
  const { c } = useTheme();
  const isToggle = toggle !== undefined;
  return (
    <Pressable
      accessibilityRole={isToggle ? 'switch' : 'button'}
      accessibilityState={isToggle ? { checked: toggle } : undefined}
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.input }]}>
      <Icon name={icon} size={22} color="muted" />
      <View style={styles.text}>
        <Txt>{title}</Txt>
        {!!sub && (
          <Txt kind="caption" color="muted" numberOfLines={2}>
            {sub}
          </Txt>
        )}
      </View>
      {!!value && (
        <Txt kind="caption" color={active ? 'text' : 'muted'} numberOfLines={1}>
          {value}
        </Txt>
      )}
      {isToggle ? (
        <View pointerEvents="none">
          <Switch
            value={toggle}
            trackColor={{ false: c.line, true: c.on }}
            thumbColor={OVER.white}
            activeThumbColor={OVER.white}
          />
        </View>
      ) : (
        <Icon name="chevron-right" size={18} color="muted" />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: { paddingHorizontal: 26, paddingTop: SPACE.l, paddingBottom: SPACE.s },
  card: {
    marginHorizontal: SPACE.s,
    borderRadius: RADIUS.m,
    paddingVertical: SPACE.xs,
    overflow: 'hidden',
  },
  row: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.m,
    paddingLeft: 26,
    paddingRight: SPACE.l,
    paddingVertical: SPACE.s,
  },
  text: { flex: 1 },
});
