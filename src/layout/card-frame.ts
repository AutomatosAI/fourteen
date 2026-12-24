// A card's styles, pure (use-card-sheet.ts reads the window for it).

import { cardMaxHeight, sheetWidth, type CardRoom } from './measures';
import type { WidthClass } from './width';

export type CardFrameRoom = CardRoom & Readonly<{ windowWidth: number }>;

export function cardFrame(size: WidthClass, radius: number, room: CardFrameRoom) {
  if (size === 'compact') return null;
  return Object.freeze({
    dock: Object.freeze({ justifyContent: 'center' as const, alignItems: 'center' as const }),
    sheet: Object.freeze({
      width: sheetWidth(room.windowWidth, size),
      maxHeight: cardMaxHeight(room),
      borderWidth: 1,
      borderRadius: radius,
      borderTopLeftRadius: radius,
      borderTopRightRadius: radius,
    }),
    grabber: Object.freeze({ opacity: 0 }),
  });
}
