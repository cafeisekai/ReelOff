import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export default function ChannelChips({ channels, activeChannelId, onSelect }) {
  if (!channels || channels.length < 2) return null;

  const chip = (id, label) => {
    const active = (activeChannelId || null) === id;
    return (
      <TouchableOpacity
        key={id || 'all'}
        style={[styles.chip, active && styles.chipActive]}
        onPress={() => onSelect(id)}
        activeOpacity={0.7}>
        <Text style={[styles.text, active && styles.textActive]}>{label}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container} pointerEvents="box-none">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}>
        {chip(null, 'Semua')}
        {channels.map((c) => chip(c.id, `#${c.name}`))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 12, marginVertical: 10 },
  row: { alignItems: 'center', paddingVertical: 6 },
  chip: {
    backgroundColor: 'rgba(0,0,0,0.35)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginRight: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  chipActive: { backgroundColor: '#fff', borderColor: 'rgba(0,0,0,0.08)' },
  text: { color: '#eee', fontSize: 13, fontWeight: '600' },
  textActive: { color: '#000' },
});
