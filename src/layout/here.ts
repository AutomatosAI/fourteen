// What is kept on the device alone says so on an iPad (PRD-009 section 7): a second device starts
// with none of it. A phone's words are the ones it always had.

import { deviceWord } from './device';

/** " only", after "on this iPad"; nothing on a phone. */
export const onlyOnAPad = (): ' only' | '' => (deviceWord() === 'iPad' ? ' only' : '');

/** " On this iPad only." after a line that says nothing of it, closing the line's own sentence
 *  with `stop` where it has none; nothing at all on a phone. */
export const andHereOnly = (stop: '.' | '' = ''): string =>
  deviceWord() === 'iPad' ? `${stop} On this iPad only.` : '';
