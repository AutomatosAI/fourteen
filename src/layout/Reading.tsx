// Words or a form held to a line that stays readable (the iPad standard, T5), centred in its room.
// For content inside a full-width screen; a plain <Screen> already does this. In a compact window
// it is a plain view.

import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { columnStyle, type ContentWidth } from './measures';
import { useWidthClass } from './use-layout';

export type ReadingProps = Readonly<{
  children: ReactNode;
  width?: Exclude<ContentWidth, 'full'>;
  style?: StyleProp<ViewStyle>;
}>;

export function Reading({ children, width = 'reading', style }: ReadingProps) {
  const size = useWidthClass();
  return <View style={[style, columnStyle(size, width)]}>{children}</View>;
}
