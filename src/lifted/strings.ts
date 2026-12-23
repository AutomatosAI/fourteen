// User-facing copy for what you lifted (PRD-002 US-204): on a move of a workout's main part.

import { deviceWord } from '../layout/device';
import { andHereOnly } from '../layout/here';

export const LIFTED_COPY = Object.freeze({
  field: 'Kilos used',
  helper: `Kept on this ${deviceWord()} only. Nobody else sees it.`,
  lastTime: (kilos: string) => `Last time: ${kilos}${andHereOnly('.')}`,
  /** After every rep last time (PRD-004 US-412): a little more, offered and never filled in. */
  tryMore: (kilos: string, more: string) =>
    `Last time: ${kilos}, every rep. Try ${more} if it felt easy.${andHereOnly('')}`,
  problem: 'Type the kilos as a number, like 20 or 22.5.',
});
