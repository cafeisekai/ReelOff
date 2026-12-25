import createIconSet from '@expo/vector-icons/createIconSet';

import GLYPHS from './ikon.json';
import { useTheme } from './theme';

// Lucide (lucide.dev) dalam satu huruf ikon; dibuat oleh tools/ikon/bangun.py.
const Glyph = createIconSet(GLYPHS, 'ReeloffIkon', require('../../assets/ikon/ikon.ttf'));

export const ICON_FONTS = Glyph.font;

/** name: nama Lucide, akhiran "-isi" = terisi. color: nama token tema atau nilai dari OVER. */
export default function Icon({ name, size = 24, color = 'text', style }) {
  const { c } = useTheme();
  return <Glyph name={name} size={size} color={c[color] || color} style={style} />;
}

const KIND = { video: 'play-isi', gif: 'image-play', image: 'image', album: 'images' };

/** Ikon jenis media: 'video' | 'gif' | 'image' (lihat typeOfItem di data/items), atau 'album'. */
export const KindIcon = ({ type, ...rest }) => <Icon name={KIND[type] || KIND.video} {...rest} />;
