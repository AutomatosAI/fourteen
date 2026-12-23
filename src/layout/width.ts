// How much room the window has (the iPad standard, T1): one function turns its width into compact,
// medium or wide, and everything that lays out asks for that and nothing else. The room decides,
// never the device: a narrow window on a tablet is the phone's layout. Pure.

export type WidthClass = 'compact' | 'medium' | 'wide';

/** The first width that is medium, in points: under it is a phone's layout. */
export const MEDIUM_FROM = 600;
/** The first width that is wide, in points. */
export const WIDE_FROM = 960;

export function widthClass(windowWidth: number): WidthClass {
  // a width that is no number is the phone's layout
  if (!(windowWidth >= MEDIUM_FROM)) return 'compact';
  return windowWidth >= WIDE_FROM ? 'wide' : 'medium';
}
