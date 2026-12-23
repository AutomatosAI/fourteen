// How tall a move's picture may stand where it is read from across a room (the iPad standard;
// PRD-009 US-906): the player gives it on more room than a phone's. Null everywhere else, where the
// picture stands as size.ts has it.

import { createContext, useContext } from 'react';

export const PictureRoom = createContext<number | null>(null);

export function usePictureRoom(): number | null {
  return useContext(PictureRoom);
}
