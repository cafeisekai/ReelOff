import { ActivityIndicator, StyleSheet, Text, TouchableOpacity } from 'react-native';

/**
 * The "HD" button: loads the original picture (full resolution) for the one on screen.
 * `variant="glass"` is the round translucent look of the playlist screens; the default is the
 * bare icon style of the top bar. Renders nothing when the picture has no better version.
 */
export default function OriginalButton({ action, variant = 'bare', style }) {
  if (!action?.available) return null;
  const glass = variant === 'glass';
  return (
    <TouchableOpacity
      style={[glass ? styles.glass : styles.bare, style]}
      onPress={action.toggle}
      hitSlop={8}
      activeOpacity={0.7}>
      {action.loading ? (
        <ActivityIndicator size="small" color="#fff" />
      ) : (
        <Text style={[styles.label, action.active && styles.labelOn, !glass && styles.shadow]}>
          HD
        </Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  bare: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  glass: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(30,30,30,0.7)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  label: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#fff',
    overflow: 'hidden',
  },
  labelOn: { color: '#000', backgroundColor: '#fff' },
  shadow: {
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
});
