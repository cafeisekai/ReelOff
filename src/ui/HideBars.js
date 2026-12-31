import { requireNativeView } from 'expo';
import { useEffect } from 'react';
import { Platform, StyleSheet } from 'react-native';

import Files from '../data/files';

// Tampilan kosong (BilahTersembunyiView.kt) yang menyembunyikan bilah sistem di jendela tempat ia dipasang.
const HiddenBars =
  Files && Platform.OS === 'android' ? requireNativeView('ReeloffFiles', 'BilahTersembunyi') : null;

const styles = StyleSheet.create({ spot: { position: 'absolute', width: 1, height: 1 } });
const bars = HiddenBars && <HiddenBars pointerEvents="none" style={styles.spot} />;

let open = 0; // layar penuh yang sedang terbuka

/** Dipasang di dalam Modal layar penuh: jam, baterai, dan garis gestur sembunyi selama terbuka. */
export function HideBars() {
  useEffect(() => {
    open += 1;
    return () => {
      open -= 1;
    };
  }, []);
  return bars;
}

/** Untuk lembar: jendelanya sendiri, jadi bilah akan muncul lagi bila dibuka di atas layar penuh. */
export const KeepBarsHidden = () => (open > 0 ? bars : null);
