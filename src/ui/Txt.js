import { Text } from 'react-native';

import { useTheme } from './theme';
import { FONT, MAX_FONT_SCALE, TYPE } from './tokens';

/**
 * Satu-satunya jalan menampilkan teks.
 * kind: display | title | body | caption | nav | clock. weight: 400 | 500 | 600 | 700.
 * color: nama token tema ('text', 'muted', 'accent') atau nilai dari OVER.
 */
export default function Txt({ kind = 'body', weight, color = 'text', style, children, ...rest }) {
  const { c } = useTheme();
  const { weight: own, ...type } = TYPE[kind];
  return (
    <Text
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      {...rest}
      style={[
        type,
        { fontFamily: FONT[weight || own], color: c[color] || color, includeFontPadding: false },
        style,
      ]}>
      {children}
    </Text>
  );
}
