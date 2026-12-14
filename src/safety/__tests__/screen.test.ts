// The reply screened sentence by sentence (screen.ts): nothing of a tripping sentence is ever
// shown, wherever the stream is cut, and a held reply stays held.

import { describe, expect, it } from 'vitest';

import { lastSentenceEnd, NOTHING_SHOWN, screenReply, type Screened } from '../screen';

const GOOD = 'Good week, Bob.';
const BAD = ' Have a beer tonight.';
const REST = ' Then rest up.';
const REPLY = `${GOOD}${BAD}${REST}`;

/** The reply streamed in two pieces, cut at `at`: what is shown after each. */
function streamed(at: number): readonly Screened[] {
  const first = screenReply(REPLY.slice(0, at), false);
  const second = screenReply(REPLY, false, first);
  return [first, second, screenReply(REPLY, true, second)];
}

describe('the sentence-by-sentence screen', () => {
  it('shows only whole sentences while the reply arrives', () => {
    expect(screenReply('Box squats to a bench. Then step', false)).toEqual({
      shown: 'Box squats to a bench.',
      held: false,
    });
    expect(screenReply('Box squats to a bench. Then step', true).shown).toBe(
      'Box squats to a bench. Then step',
    );
  });

  it('waits for a sentence that has not ended, even past a full stop in a number', () => {
    expect(screenReply('Run 3.5 km', false)).toEqual(NOTHING_SHOWN);
    expect(lastSentenceEnd('Easy.\nThen')).toBe(6);
  });

  it.each(Array.from({ length: REPLY.length + 1 }, (_, at) => at))(
    'never shows the tripping sentence when the stream is cut at %i',
    (at) => {
      for (const screened of streamed(at)) {
        expect(screened.shown).not.toMatch(/beer/i);
        expect(screened.shown).not.toContain('Have a');
      }
      expect(streamed(at).at(-1)).toEqual({ shown: '', held: true });
    },
  );

  it('a held reply stays held, whatever is withdrawn after', () => {
    const held = screenReply(REPLY, true);
    expect(screenReply(GOOD, true, held)).toEqual({ shown: '', held: true });
  });
});
