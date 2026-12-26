import { Image } from 'expo-image';

import { useTheme } from './theme';

const APP_ICON = require('../../assets/icon.png');

/** Foto kreator berbentuk bulat; tanpa foto (atau tanpa kreator) memakai ikon aplikasi. */
export default function Avatar({ url, size = 48, style }) {
  const { c } = useTheme();
  return (
    <Image
      source={url ? { uri: url } : APP_ICON}
      placeholder={APP_ICON}
      placeholderContentFit="cover"
      contentFit="cover"
      cachePolicy="memory-disk"
      style={[
        { width: size, height: size, borderRadius: size / 2, backgroundColor: c.photo },
        style,
      ]}
    />
  );
}
