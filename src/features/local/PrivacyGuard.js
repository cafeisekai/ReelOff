import { Image } from 'expo-image';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { usePrefs } from '../../data/PrefsProvider';
import { useActiveMedia } from '../../data/activeMedia';
import Files from '../../data/files';

// Gambar untuk lapisan buram: media lokal dibaca modul dari alamatnya, media server hanya
// dari cache yang sudah ada (tidak mengunduh apa pun).
async function posterPath(media) {
  if (!media) return null;
  if (media.source === 'local') return media.uri;
  for (const uri of [media.posterUri, media.thumbUri]) {
    const path = uri && (await Image.getCachePathAsync(uri).catch(() => null));
    if (path) return path;
  }
  return null;
}

/** Menyiapkan tampilan aplikasi di recent apps. Lapisannya dipasang oleh kode Android. */
export default function PrivacyGuard() {
  const { prefs } = usePrefs();
  const media = useActiveMedia();
  // Mengosongkan pratinjau baru ada di Android 13.
  const mode = prefs.recents === 'blank' && Platform.Version < 33 ? 'blur' : prefs.recents;

  useEffect(() => {
    if (!Files?.setPrivacy) return undefined;
    let alive = true;
    let timer = null;
    const apply = async (retry) => {
      const path = mode === 'blur' ? await posterPath(media) : null;
      if (!alive) return;
      Promise.resolve(Files.setPrivacy(mode, path)).catch(() => {});
      // Poster media yang baru tampil mungkin belum selesai dimuat.
      if (retry && mode === 'blur' && media && !path) timer = setTimeout(apply, 2000);
    };
    apply(true);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [mode, media]);

  return null;
}
