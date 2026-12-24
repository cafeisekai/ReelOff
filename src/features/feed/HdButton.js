import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { SHADOW } from './layout';
import { useOriginalAction } from './originalBridge';
import Txt from '../../ui/Txt';
import { OVER, RADIUS, SIZE } from '../../ui/tokens';

/**
 * Tombol HD: memuat file asli gambar yang tampil. Tidak tampil bila tidak ada versi yang lebih
 * besar; terisi putih saat versi asli aktif.
 */
export default function HdButton() {
  const action = useOriginalAction();
  if (!action?.available) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="HD"
      accessibilityState={{ selected: action.active }}
      style={styles.button}
      onPress={action.toggle}>
      {action.loading ? (
        <ActivityIndicator size="small" color={OVER.white} />
      ) : (
        <Txt
          kind="nav"
          weight={700}
          color={action.active ? OVER.black : OVER.white}
          style={[styles.label, action.active ? styles.on : SHADOW]}>
          HD
        </Txt>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: SIZE.touch, height: SIZE.touch, alignItems: 'center', justifyContent: 'center' },
  label: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: RADIUS.s,
    borderWidth: 1.5,
    borderColor: OVER.white,
    overflow: 'hidden',
  },
  on: { backgroundColor: OVER.white },
});
