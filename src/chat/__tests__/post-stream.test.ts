// A group post that names a coach, as one state (post-stream.ts): saved first, then each coach's
// turn through the one reducer, an error between turns stopping the rest, end closing it, and a
// stream cut before saved meaning the post did not go.

import { describe, expect, it } from 'vitest';

import type { CoachFrame } from '../../coaches/stream';
import { applyPostFrame, isHeldTurn, posted, POSTING } from '../post-stream';
import { message } from './fixtures';

const run = (frames: readonly CoachFrame[]) => frames.reduce(applyPostFrame, POSTING);
const SAVED: CoachFrame = { kind: 'saved', item: message('m-1', 1) };
const END: CoachFrame = { kind: 'end', replyId: null, itemId: 'm-1' };

describe('a post’s stream', () => {
  it('reads saved, each turn and its end', () => {
    const state = run([
      SAVED,
      { kind: 'turn', coach: 'trainer' },
      { kind: 'text', text: 'Long, easy run.' },
      { kind: 'turn-end', coach: 'trainer', itemId: 'c-1' },
      { kind: 'turn', coach: 'chef' },
      { kind: 'text', text: 'Pasta.' },
      { kind: 'turn-end', coach: 'chef', itemId: 'c-2' },
      END,
    ]);
    expect(posted(state)).toBe(true);
    expect(state.saved?.id).toBe('m-1');
    expect(state.over).toBe(true);
    expect(state.turns.map((turn) => [turn.coach, turn.reply.state, turn.itemId])).toEqual([
      ['trainer', 'done', 'c-1'],
      ['chef', 'done', 'c-2'],
    ]);
  });

  it('fails the turn an error lands in, and stops on an error between turns', () => {
    const state = run([
      SAVED,
      { kind: 'turn', coach: 'trainer' },
      { kind: 'error', code: 'turn_failed' },
      { kind: 'turn-end', coach: 'trainer', itemId: null },
      { kind: 'error', code: 'room_busy' },
      END,
    ]);
    expect(state.turns[0]?.reply.state).toBe('failed');
    expect(state.stopped).toBe('room_busy');
  });

  it('marks a turn cut off when the stream stops in it, and did not post without saved', () => {
    const state = run([{ kind: 'cut' }]);
    expect(posted(state)).toBe(false);
    expect(state.over).toBe(true);
    const cut = run([
      SAVED,
      { kind: 'turn', coach: 'auto' },
      { kind: 'text', text: 'Half' },
      { kind: 'cut' },
    ]);
    expect(cut.turns[0]?.reply.state).toBe('cut');
  });

  it('closes a turn that never ended when end comes', () => {
    const state = run([SAVED, { kind: 'turn', coach: 'auto' }, { kind: 'text', text: 'Hi.' }, END]);
    expect(state.turns[0]?.reply.state).toBe('cut');
  });

  it('holds back a turn that trips', () => {
    const state = run([
      SAVED,
      { kind: 'turn', coach: 'auto' },
      { kind: 'text', text: 'Have a beer, Bob. And' },
    ]);
    expect(isHeldTurn(state.turns[0]!)).toBe(true);
    expect(state.turns[0]?.reply.screened.shown).toBe('');
  });

  it('ignores a saved item it cannot read and everything after it is over', () => {
    expect(run([{ kind: 'saved', item: { id: 1 } }]).saved).toBeNull();
    const over = run([SAVED, END]);
    expect(applyPostFrame(over, { kind: 'turn', coach: 'auto' })).toBe(over);
  });
});
