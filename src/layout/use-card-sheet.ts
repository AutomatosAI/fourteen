// What a sheet wears over its own style when it is a card (the iPad standard, T6): from medium up
// it stands in the middle of the window, no wider than 560, rounded all round, with no grabber to
// pull. Null when compact, so a phone's sheet is drawn as it always was.

import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardHeight } from '../ui/use-keyboard-height';
import { cardFrame } from './card-frame';
import { widthClass } from './width';

export function useCardSheet(radius: number) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  return cardFrame(widthClass(width), radius, {
    windowWidth: width,
    windowHeight: height,
    keyboard,
    safeTop: insets.top,
    safeBottom: insets.bottom,
  });
}
