import { Text, type TextProps } from 'react-native';

import { colors, type ColorToken, type TypeVariant, type as typeScale } from '@/theme';

type Props = TextProps & {
  variant?: TypeVariant;
  color?: ColorToken;
};

/** Text with a variant from the design type scale. Use this instead of raw `<Text>`. */
export function AppText({ variant = 'body', color, style, ...rest }: Props) {
  return <Text {...rest} style={[typeScale[variant], color ? { color: colors[color] } : null, style]} />;
}
