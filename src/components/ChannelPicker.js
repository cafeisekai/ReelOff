import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import {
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
 * Small list that pops up right above the "#channel" label in the caption.
 * It has no dimmed backdrop; a tap anywhere outside the list just closes it.
 * `anchor` is the label's position on screen ({ x, y }).
 */
export default function ChannelPicker({
  visible,
  anchor,
  channels,
  activeChannelId,
  onSelect,
  onClose,
}) {
  const rows = [
    { id: null, label: 'Semua channel' },
    ...channels.map((c) => ({ id: c.id, label: `#${c.name}` })),
  ];
  const height = Math.min(MAX_HEIGHT, rows.length * ROW_HEIGHT + 12);
  const top = Math.max(70, (anchor?.y ?? 400) - height - 8);
  const left = Math.max(12, anchor?.x ?? 16);

  const pick = (id) => {
    Haptics.selectionAsync().catch(() => {});
    onClose();
    if (id !== (activeChannelId || null)) onSelect(id);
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
          <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
            {rows.map((row) => {
              const active = (activeChannelId || null) === row.id;
              return (
                <TouchableOpacity
                  key={row.id || 'all'}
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
