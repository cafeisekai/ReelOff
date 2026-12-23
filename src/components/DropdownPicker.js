import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

const ROW_HEIGHT = 44;
const MAX_HEIGHT = 264;

/**
 * Small drop-down list that pops up right above a chip in the caption (the "#channel"
 * label, the thread label, the playlist part). It has no dimmed backdrop; a tap anywhere
 * outside the list just closes it. `anchor` is the chip's position on screen ({ x, y }),
 * `rows` is [{ id, label }] and `activeId` marks the current row. With `loading` and no
 * rows yet it shows a spinner line instead.
 */
export default function DropdownPicker({
  visible,
  anchor,
  rows,
  activeId = null,
  loading = false,
  onSelect,
  onClose,
}) {
  const height = Math.min(MAX_HEIGHT, Math.max(rows.length, 1) * ROW_HEIGHT + 12);
  const top = Math.max(70, (anchor?.y ?? 400) - height - 8);
  const left = Math.max(12, anchor?.x ?? 16);

  const pick = (id) => {
    Haptics.selectionAsync().catch(() => {});
    onClose();
    if (id !== (activeId || null)) onSelect(id);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose}>
        <View style={[styles.card, { top, left, maxHeight: height }]}>
          {loading && rows.length === 0 && (
            <View style={styles.row}>
              <ActivityIndicator size="small" color="#fff" />
              <Text style={styles.label}>Memuat…</Text>
            </View>
          )}
          <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
            {rows.map((row) => {
              const active = (activeId || null) === row.id;
              return (
                <TouchableOpacity
                  key={row.id || 'none'}
                  style={styles.row}
                  activeOpacity={0.6}
                  onPress={() => pick(row.id)}>
                  <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
                    {row.label}
                  </Text>
                  {active && <Ionicons name="checkmark" size={16} color="#fff" />}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    minWidth: 170,
    maxWidth: 260,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: 'rgba(28,28,30,0.96)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    elevation: 12,
  },
  row: {
    height: ROW_HEIGHT,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  label: { color: 'rgba(255,255,255,0.75)', fontSize: 15, fontWeight: '600', flexShrink: 1 },
  labelActive: { color: '#fff', fontWeight: '800' },
});
