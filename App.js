import { TikTokSans_400Regular } from '@expo-google-fonts/tiktok-sans/400Regular';
import { TikTokSans_500Medium } from '@expo-google-fonts/tiktok-sans/500Medium';
import { TikTokSans_600SemiBold } from '@expo-google-fonts/tiktok-sans/600SemiBold';
import { TikTokSans_700Bold } from '@expo-google-fonts/tiktok-sans/700Bold';
import { useFonts } from 'expo-font';
import { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DataProvider } from './src/data/DataProvider';
import { PrefsProvider } from './src/data/PrefsProvider';
import { CollectionsProvider } from './src/data/useCollections';
import { LocalProvider } from './src/features/local/LocalProvider';
import AppShell from './src/shell/AppShell';
import { NavProvider } from './src/shell/nav';
import { ICON_FONTS } from './src/ui/Icon';
import { ThemeProvider } from './src/ui/theme';

export default function App() {
  // Naik setelah cadangan dipulihkan: semua bagian dibaca ulang dari penyimpanan.
  const [restored, setRestored] = useState(0);
  const [ready] = useFonts({
    TikTokSans_400Regular,
    TikTokSans_500Medium,
    TikTokSans_600SemiBold,
    TikTokSans_700Bold,
    ...ICON_FONTS,
  });
  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <PrefsProvider key={restored}>
        <ThemeProvider>
          <CollectionsProvider>
            <LocalProvider>
              <DataProvider>
                <NavProvider>
                  <AppShell onRestored={() => setRestored((n) => n + 1)} />
                </NavProvider>
              </DataProvider>
            </LocalProvider>
          </CollectionsProvider>
        </ThemeProvider>
      </PrefsProvider>
    </SafeAreaProvider>
  );
}
