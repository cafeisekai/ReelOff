import { Modal, Pressable, StyleSheet, Text, TouchableOpacity } from 'react-native';

import { C } from '../utils/theme';

/**
 * Dialog pilihan bertema gelap, pengganti Alert bawaan Android.
 * `choice` = { title, message, options: [{ text, onPress }] } atau null. "Batal" selalu ada.
 */
export default function ChoiceDialog({ choice, onClose }) {
  return (
    <Modal
      visible={!!choice}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={styles.card}>
          <Text style={styles.title}>{choice?.title}</Text>
          <Text style={styles.message}>{choice?.message}</Text>
          {choice?.options.map((o) => (
            <TouchableOpacity
              key={o.text}
              style={styles.button}
              activeOpacity={0.7}
              onPress={() => {
                onClose();
                o.onPress();
              }}>
              <Text style={styles.buttonText}>{o.text}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={styles.cancel} activeOpacity={0.7} onPress={onClose}>
            <Text style={styles.cancelText}>Batal</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  card: {
    alignSelf: 'stretch',
    padding: 20,
    gap: 10,
    borderRadius: 24,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  title: { color: '#fff', fontSize: 18, fontWeight: '700' },
  message: { color: C.muted, fontSize: 14, lineHeight: 20, marginBottom: 6 },
  button: { paddingVertical: 13, borderRadius: 14, alignItems: 'center', backgroundColor: '#fff' },
  buttonText: { color: '#000', fontSize: 14, fontWeight: '700' },
  cancel: { paddingVertical: 10, alignItems: 'center' },
  cancelText: { color: C.muted, fontSize: 14, fontWeight: '600' },
});
