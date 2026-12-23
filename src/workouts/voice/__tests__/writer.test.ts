// Who wrote the workout under way (app standard 9.4): a coach, or nobody the app knows to be one.

import { describe, expect, it } from 'vitest';

import { writerOf } from '../writer';
import { started } from './fixtures';

const noBook = () => null;
const BOOK_ID = '4f0c6c1e-0000-4000-8000-000000000001';

describe('who wrote it', () => {
  it('is Trainer for a programme’s session and for a draft just asked for', () => {
    const session = started({ programme: { id: 'p', session: 0, weeks: 4 } });
    expect(writerOf(session, undefined, noBook)).toBe('trainer');
    expect(writerOf(started(), undefined, noBook)).toBe('trainer');
  });

  it('reads a library workout’s writer from its id, and the app’s own has none', () => {
    const coached = started({ itemId: 'trainer-fifteen-minute-easy-mobility' });
    expect(writerOf(coached, undefined, noBook)).toBe('trainer');
    expect(writerOf(started({ itemId: 'app-bodyweight-20' }), undefined, noBook)).toBeNull();
  });

  it('takes a book’s workout as the book says', () => {
    const player = started({ itemId: BOOK_ID });
    expect(writerOf(player, undefined, () => 'trainer')).toBe('trainer');
    expect(writerOf(player, undefined, () => 'app')).toBeNull();
    expect(writerOf(player, undefined, () => null)).toBeNull();
  });

  it('takes a room’s workout as the room says, and claims nothing of a room not yet read', () => {
    expect(writerOf(started(), 'trainer', noBook)).toBe('trainer');
    expect(writerOf(started(), 'app', noBook)).toBeNull();
    expect(writerOf(started(), null, noBook)).toBeNull();
  });
});
