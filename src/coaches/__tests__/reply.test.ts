// The one reply reducer (reply.ts): text in order, a withdraw takes back its last exact
// occurrence, an error fails the reply, end closes it with its replyId, a cut keeps what arrived,
// and nothing changes once it has closed. Screened at every step: a tripping sentence is never in
// what may be drawn, wherever the stream is cut, and a held reply stays held.

import { describe, expect, it } from 'vitest';

import { applyFrame, isHeld, REPLY_MOST, STARTING, withoutLast, type Reply } from '../reply';
import type { CoachFrame } from '../stream';

const text = (words: string): CoachFrame => ({ kind: 'text', text: words });
const END: CoachFrame = { kind: 'end', replyId: 'r-1', itemId: null };

const run = (frames: readonly CoachFrame[], from: Reply = STARTING) =>
  frames.reduce(applyFrame, from);

describe('the reply reducer', () => {
  it('adds text in order and shows whole sentences while it streams', () => {
    const reply = run([text('Easy run. Then '), text('rest')]);
    expect(reply.state).toBe('streaming');
    expect(reply.screened.shown).toBe('Easy run.');
    const done = applyFrame(reply, END);
    expect(done).toMatchObject({ state: 'done', replyId: 'r-1' });
    expect(done.screened.shown).toBe('Easy run. Then rest');
  });

  it('takes back the last exact occurrence a withdraw names', () => {
    expect(withoutLast('a b a', 'a')).toBe('a b ');
    expect(withoutLast('abc', 'x')).toBe('abc');
    expect(withoutLast('abc', '')).toBe('abc');
    const reply = run([
      text('Run. Swim. Run.'),
      { kind: 'withdraw', text: ' Run.', coach: null },
      END,
    ]);
    expect(reply.screened.shown).toBe('Run. Swim.');
  });

  it('marks an error failed with its code, a cut as cut, keeping what arrived', () => {
    const failed = run([text('Good week.'), { kind: 'error', code: 'turn_failed' }]);
    expect(failed).toMatchObject({ state: 'failed', code: 'turn_failed' });
    expect(failed.screened.shown).toBe('Good week.');
    const cut = run([text('Good week. Then'), { kind: 'cut' }]);
    expect(cut.state).toBe('cut');
    expect(cut.screened.shown).toBe('Good week. Then');
  });

  it('changes nothing after it has closed', () => {
    const done = run([text('Done.'), END]);
    expect(run([text(' More.'), { kind: 'cut' }], done)).toBe(done);
  });

  it('stops growing at the most a reply holds', () => {
    const reply = run([text('a'.repeat(REPLY_MOST)), text('b')]);
    expect(reply.unscreened.length).toBe(REPLY_MOST);
  });

  it('holds back a reply that trips, and it stays held', () => {
    const reply = run([text('Good week. Have a beer, Bob.'), text(' Then rest.'), END]);
    expect(isHeld(reply)).toBe(true);
    expect(reply.screened.shown).toBe('');
  });

  const REPLY = 'Good week, Bob. Have a beer tonight. Then rest up.';
  it.each(Array.from({ length: REPLY.length + 1 }, (_, at) => at))(
    'never shows the tripping sentence when the stream is cut at %i',
    (at) => {
      const cut = run([text(REPLY.slice(0, at)), { kind: 'cut' }]);
      expect(cut.screened.shown).not.toMatch(/beer/i);
      const whole = run([text(REPLY.slice(0, at)), text(REPLY.slice(at)), END]);
      expect(whole.screened.shown).not.toMatch(/beer/i);
      expect(isHeld(whole)).toBe(true);
    },
  );
});
