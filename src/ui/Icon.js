import { Ionicons, MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';

import { useTheme } from './theme';

const SETS = { ion: Ionicons, mci: MaterialCommunityIcons, mi: MaterialIcons };

export const ICON_FONTS = {
  ...Ionicons.font,
  ...MaterialCommunityIcons.font,
  ...MaterialIcons.font,
};

/** set: 'ion' (bawaan), 'mci', atau 'mi'. color: nama token tema atau nilai dari OVER. */
export default function Icon({ set = 'ion', name, size = 24, color = 'text', style }) {
  const { c } = useTheme();
  const Set = SETS[set];
  return <Set name={name} size={size} color={c[color] || color} style={style} />;
}

const KIND = { video: 'movie-open-play', gif: 'file-gif-box', image: 'image-outline' };

/** Ikon jenis media: 'video' | 'gif' | 'image' (lihat typeOfItem di data/items). */
export const KindIcon = ({ type, ...rest }) => (
  <Icon set="mci" name={KIND[type] || KIND.video} {...rest} />
);
