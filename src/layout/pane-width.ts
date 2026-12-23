// How wide the column something is drawn in is, for what has to decide by it (a row's picture above
// its words, or beside them): a column's own width beside another, the window's otherwise.

import { createContext, useContext } from 'react';
import { useWindowDimensions } from 'react-native';

export const PaneWidth = createContext<number | null>(null);

export function useRoomWidth(): number {
  const { width } = useWindowDimensions();
  return useContext(PaneWidth) ?? width;
}
