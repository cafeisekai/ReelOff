import { Ionicons } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { CollectionsProvider } from './src/hooks/useCollections';
import HomeScreen from './src/screens/HomeScreen';

export default function App() {
  // Pre-load the Ionicons font so ALL icons render correctly in production APK
  // Bumped after a backup is restored: remounting the tree makes every hook read the
  // restored settings from storage again.
  const [restoreEpoch, setRestoreEpoch] = useState(0);
  const [fontsLoaded] = useFonts({
    ...Ionicons.font,
  });

  // Do not render the UI until fonts are confirmed available
  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <View style={styles.container}>
        <StatusBar style="light" />
        <CollectionsProvider key={restoreEpoch}>
          <HomeScreen onRestored={() => setRestoreEpoch((n) => n + 1)} />
        </CollectionsProvider>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
});
