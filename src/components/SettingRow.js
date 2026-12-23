import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { C } from '../utils/theme';

/** Baris pengaturan ringkas. `active` mewarnai ikon; `children` menggantikan panah. */
export function SettingRow({ icon, active, title, sub, children, last, ...press }) {
  return (
    <TouchableOpacity style={styles.row} activeOpacity={0.7} disabled={!!children} {...press}>
      <Ionicons name={icon} size={20} color={active ? C.on : C.muted} />
      <View style={[styles.body, !last && styles.line]}>
        <View style={styles.text}>
          <Text style={styles.title}>{title}</Text>
          {!!sub && (
            <Text style={styles.sub} numberOfLines={1} ellipsizeMode="middle">
              {sub}
            </Text>
          )}
        </View>
        {children || <Ionicons name="chevron-forward" size={18} color={C.muted} />}
      </View>
    </TouchableOpacity>
  );
}

export function Segmented({ options, value, onChange }) {
  return (
    <View style={styles.segment}>
      {options.map(([key, label]) => (
        <Pressable
          key={key}
          style={[styles.option, value === key && styles.optionActive]}
          onPress={() => onChange(key)}>
          <Text style={[styles.optionText, value === key && styles.optionTextActive]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 14 },
  body: {
    flex: 1,
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 10,
    paddingVertical: 7,
  },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  text: { flex: 1 },
  title: { color: C.text, fontSize: 15, fontWeight: '600' },
  sub: { color: C.muted, fontSize: 12, marginTop: 1 },
  segment: { flexDirection: 'row', backgroundColor: C.input, borderRadius: 8, padding: 2 },
  option: { minWidth: 58, alignItems: 'center', paddingVertical: 6, borderRadius: 6 },
  optionActive: { backgroundColor: C.accent },
  optionText: { color: C.muted, fontSize: 13, fontWeight: '700' },
  optionTextActive: { color: '#fff' },
});
