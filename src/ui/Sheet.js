import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from './Header';
import { KeepBarsHidden } from './HideBars';
import Icon from './Icon';
import Txt from './Txt';
import { useTheme } from './theme';
import { ToastHost } from './toast';
import { OVER, RADIUS, SIZE, SPACE } from './tokens';

/** Lembar bawah. Isi yang panjang bisa digulir (matikan dengan scroll={false}). */
export default function Sheet({ visible, onClose, title, children, footer, scroll = true }) {
  const { c } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const shown = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) setMounted(true);
    Animated.timing(shown, {
      toValue: visible ? 1 : 0,
      duration: visible ? 220 : 160,
      useNativeDriver: true,
    }).start(({ finished }) => finished && !visible && setMounted(false));
  }, [visible, shown]);

  if (!mounted) return null;
  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}>
      <KeepBarsHidden />
      <Animated.View style={[styles.scrim, { opacity: shown }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Tutup" />
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" style={styles.bottom} pointerEvents="box-none">
        <Animated.View
          style={[
            styles.sheet,
            { backgroundColor: c.sheet, maxHeight: height * 0.75 },
            {
              transform: [
                { translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) },
              ],
            },
          ]}>
          {title && (
            <View style={styles.head}>
              <Txt kind="title" numberOfLines={1} style={styles.title}>
                {title}
              </Txt>
              <IconButton icon="x" label="Tutup" onPress={onClose} style={styles.close} />
            </View>
          )}
          {scroll ? (
            <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll}>
              {children}
            </ScrollView>
          ) : (
            children
          )}
          {footer}
          <View style={{ height: bottom + SPACE.s }} />
        </Animated.View>
      </KeyboardAvoidingView>
      <ToastHost />
    </Modal>
  );
}

/** Baris pilihan di dalam lembar. */
export function SheetRow({ icon, title, sub, onPress, danger, checked, right }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.input }]}>
      {icon && <Icon name={icon} size={22} color={danger ? 'accent' : 'muted'} />}
      <View style={styles.rowText}>
        <Txt color={danger ? 'accent' : 'text'}>{title}</Txt>
        {sub && (
          <Txt kind="caption" color="muted">
            {sub}
          </Txt>
        )}
      </View>
      {right}
      {checked && <Icon name="check" size={22} color="accent" />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: OVER.scrim },
  bottom: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: RADIUS.l, borderTopRightRadius: RADIUS.l, overflow: 'hidden' },
  head: { height: 52, justifyContent: 'center', paddingHorizontal: 52 },
  title: { textAlign: 'center' },
  close: { position: 'absolute', right: SPACE.xs },
  scroll: { flexGrow: 0, flexShrink: 1 },
  row: {
    minHeight: SIZE.touch + 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.m,
    paddingHorizontal: SPACE.l,
    paddingVertical: SPACE.s,
  },
  rowText: { flex: 1 },
});
