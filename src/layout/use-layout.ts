// The window's room as hooks: what a screen asks instead of measuring the window itself. Each
// follows the window as it turns or is resized.

import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTokens } from '../styles/theme';
import type { TabBarChrome } from '../ui/tab-bar';
import { tabLabelLevel } from '../ui/tab-pill';
import { textRole } from '../ui/variants';
import { columnWidth, readingWidth, sheetWidth } from './measures';
import { railRoom } from './rail';
import { useRailRoom } from './rail-context';
import { widthClass, type WidthClass } from './width';

export function useWidthClass(): WidthClass {
  return widthClass(useWindowDimensions().width);
}

/** How wide the rail is drawn with its safe area, from the places' names; 0 when compact. */
export function useRailWidth(labels: readonly string[], chrome: TabBarChrome): number {
  const { type } = useTokens();
  const { width, fontScale } = useWindowDimensions();
  const { left } = useSafeAreaInsets();
  const level = tabLabelLevel(width, chrome.labelLevel);
  const fontSize = type[textRole('body', level)].fontSize ?? 0;
  return railRoom({ windowWidth: width, safeLeft: left, labels, fontSize, fontScale });
}

/** A reading column's width in points (measures.ts readingWidth). */
export function useReadingWidth(): number {
  const { width } = useWindowDimensions();
  return readingWidth(width, widthClass(width), useRailRoom());
}

/** A form's column in points (measures.ts columnWidth). */
export function useFormWidth(): number {
  const { width } = useWindowDimensions();
  return columnWidth(width, widthClass(width), useRailRoom(), 'form');
}

/** A sheet's width in points, for what a sheet's content must measure. */
export function useSheetWidth(): number {
  const { width } = useWindowDimensions();
  return sheetWidth(width, widthClass(width));
}
