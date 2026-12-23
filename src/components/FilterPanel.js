import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { C } from '../utils/theme';

const SEARCHABLE = 8; // di atas jumlah ini, daftar pilihan punya kotak cari

function Options({ options, value, onPick }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = q ? options.filter((o) => o.name.toLowerCase().includes(q)) : options;
  return (
    <View style={styles.options}>
      {options.length > SEARCHABLE && (
        <TextInput
          style={styles.search}
          value={query}
          onChangeText={setQuery}
          placeholder={`Cari dari ${options.length} pilihan`}
          placeholderTextColor={C.muted}
          autoCorrect={false}
        />
      )}
      <FlatList
        style={styles.list}
        data={shown}
        keyExtractor={(o) => String(o.id)}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={styles.empty}>Tidak ada.</Text>}
        renderItem={({ item }) => (
          <Pressable style={styles.option} onPress={() => onPick(item.id)}>
            <Text style={[styles.optionText, value === item.id && styles.picked]} numberOfLines={1}>
              {item.name}
            </Text>
            {item.count != null && <Text style={styles.count}>{item.count}</Text>}
            {value === item.id && <Ionicons name="checkmark" size={18} color={C.accent} />}
          </Pressable>
        )}
      />
    </View>
  );
}

/**
 * Saringan bergaya drop-down. `groups` = [{ key, title, options: [{ id, name, count }] }].
 * Satu drop-down terbuka pada satu waktu; memilih yang sudah dipilih akan melepasnya.
 */
export default function FilterPanel({ groups, values, onChange, onReset }) {
  const [open, setOpen] = useState(null);
  return (
    <ScrollView style={styles.panel} nestedScrollEnabled keyboardShouldPersistTaps="handled">
      {groups.map(({ key, title, options }) => {
        const chosen = options.find((o) => o.id === values[key]);
        return (
          <View key={key}>
            <Pressable style={styles.head} onPress={() => setOpen(open === key ? null : key)}>
              <Text style={styles.title}>{title}</Text>
              <Text style={[styles.value, chosen && styles.picked]} numberOfLines={1}>
                {chosen ? chosen.name : 'Semua'}
              </Text>
              <Ionicons
                name={open === key ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={C.muted}
              />
            </Pressable>
            {open === key && (
              <Options
                options={options}
                value={values[key]}
                onPick={(id) => {
                  onChange(key, values[key] === id ? undefined : id);
                  setOpen(null);
                }}
              />
            )}
          </View>
        );
      })}
      <Pressable style={styles.reset} onPress={onReset}>
        <Text style={styles.resetText}>Hapus semua saringan</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  panel: {
    flexGrow: 0,
    maxHeight: 360,
    marginHorizontal: 12,
    borderRadius: 10,
    backgroundColor: C.card,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 44, paddingHorizontal: 14 },
  title: { color: C.text, fontSize: 14, fontWeight: '700', width: 92 },
  value: { flex: 1, color: C.muted, fontSize: 14, textAlign: 'right' },
  picked: { color: C.accent, fontWeight: '700' },
  options: { marginHorizontal: 8, borderRadius: 8, backgroundColor: C.input },
  search: { color: C.text, fontSize: 14, paddingHorizontal: 12, paddingVertical: 8 },
  list: { maxHeight: 200 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, paddingHorizontal: 12 },
  optionText: { flex: 1, color: C.text, fontSize: 14 },
  count: { color: C.muted, fontSize: 12 },
  empty: { color: C.muted, padding: 12 },
  reset: { alignItems: 'center', paddingVertical: 12 },
  resetText: { color: C.muted, fontSize: 13, fontWeight: '700' },
});
