// The text sizes past the phone's usual ones (iOS's accessibility sizes begin at 1.79, and 1.35 is the
// largest before them): where a screen gives up a fixed row so what it is for keeps its room. Pure.

const LARGE_FROM = 1.5;

export const isLargeText = (fontScale: number): boolean => fontScale >= LARGE_FROM;
