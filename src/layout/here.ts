// What is kept on the device alone says so on an iPad (PRD-009 section 7): a second device starts
// with none of it. A phone's words are the ones it always had.

import { deviceWord } from './device';

/** " only", after "on this iPad"; nothing on a phone. */
export const onlyOnAPad = (): ' only' | '' => (deviceWord() === 'iPad' ? ' only' : '');
