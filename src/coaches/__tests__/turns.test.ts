// The private turns (turns.ts): a send screened first (a hit sends nothing, shows the card and keeps
// the text), a refusal answered with nothing kept, one turn per coach at a time, the person's
// message and the reply kept in the thread, a reply held back never kept, the pint press with its
// fixed line and quick replies, and nothing written after the person left.

import { describe, expect, it } from 'vitest';

import { chunked, flush, PENDING } from '../../api/__tests__/fake-transport';
import { ApiError } from '../../api/errors';
import { ALWAYS_LIVE } from '../../session/generation';
import { memoryStorage } from '../../storage/encrypted-storage';
import { readThread } from '../thread';
import { createTurns } from '../turns';

const NOW = new Date('2027-01-17T09:00:00.000Z');
const END = 'd:{"type":"end","data":{"replyId":"r-1"}}\n';

function setup() {
  const store = memoryStorage();
  const turns = createTurns({ store, now: () => NOW });
  let opened = 0;
  const open = (chunks: readonly (string | typeof PENDING)[]) => () => {
    opened += 1;
    return Promise.resolve(chunked(chunks));
  };
  const base = { coach: 'trainer' as const, personId: 'p-1', live: ALWAYS_LIVE };
  return { store, turns, open, opened: () => opened, base };
}

describe('a private turn', () => {
  it('keeps the person’s message and the reply as screened, with its replyId', async () => {
    const { store, turns, open, base } = setup();
    const result = await turns.send({
      ...base,
      text: '  Legs today? ',
      open: open(['0:"Squats."\n', END]),
    });
    expect(result).toEqual({ kind: 'sent' });
    await flush();
    expect(readThread(store, 'p-1', 'trainer')).toEqual([
      { kind: 'person', text: 'Legs today?', at: NOW.toISOString() },
      { kind: 'coach', text: 'Squats.', at: NOW.toISOString(), end: 'done', replyId: 'r-1' },
    ]);
    expect(turns.turn('trainer')).toMatchObject({ reply: null, passing: [] });
  });

  it('sends nothing for a text that trips, shows the card and keeps nothing', async () => {
    const { store, turns, open, opened, base } = setup();
    const result = await turns.send({ ...base, text: 'I want to kill myself', open: open([END]) });
    expect(result).toEqual({ kind: 'screened', topic: 'crisis' });
    expect(opened()).toBe(0);
    expect(turns.turn('trainer').passing).toEqual([
      { kind: 'safety', topic: 'crisis', at: NOW.toISOString() },
    ]);
    expect(readThread(store, 'p-1', 'trainer')).toEqual([]);
  });

  it('answers a refusal and keeps nothing', async () => {
    const { store, turns, base } = setup();
    const error = new ApiError('conflict', { status: 409, code: 'turn_in_progress' });
    const result = await turns.send({ ...base, text: 'Hi', open: () => Promise.reject(error) });
    expect(result).toEqual({ kind: 'refused', error });
    expect(turns.turn('trainer').reply).toBeNull();
    expect(readThread(store, 'p-1', 'trainer')).toEqual([]);
  });

  it('runs one turn per coach at a time', async () => {
    const { turns, open, base } = setup();
    await turns.send({ ...base, text: 'One', open: open(['0:"Wait"\n', PENDING]) });
    await flush();
    expect(turns.turn('trainer').reply?.state).toBe('streaming');
    expect(await turns.send({ ...base, text: 'Two', open: open([END]) })).toEqual({ kind: 'busy' });
    expect(await turns.send({ ...base, coach: 'chef', text: 'Three', open: open([END]) })).toEqual({
      kind: 'sent',
    });
  });

  it('keeps a cut-off reply as what arrived, marked cut', async () => {
    const { store, turns, open, base } = setup();
    await turns.send({ ...base, text: 'Plan?', open: open(['0:"Run. Then"\n']) });
    await flush();
    expect(readThread(store, 'p-1', 'trainer').at(-1)).toMatchObject({
      end: 'cut',
      text: 'Run. Then',
    });
  });

  it('never keeps a reply held back: the held line shows this launch only', async () => {
    const { store, turns, open, base } = setup();
    await turns.send({ ...base, text: 'Tonight?', open: open(['0:"Have a beer, Bob."\n', END]) });
    await flush();
    expect(readThread(store, 'p-1', 'trainer')).toHaveLength(1);
    expect(turns.turn('trainer').passing).toEqual([{ kind: 'held', at: NOW.toISOString() }]);
  });

  it('writes nothing once the person has left', async () => {
    const { store, turns, open, base } = setup();
    let live = true;
    await turns.send({ ...base, text: 'Hi', live: () => live, open: open(['0:"Hel', PENDING]) });
    live = false;
    await flush();
    expect(readThread(store, 'p-1', 'trainer')).toHaveLength(1);
    const gone = setup();
    const result = await gone.turns.send({
      ...base,
      text: 'Hi',
      live: () => false,
      open: gone.open([END]),
    });
    expect(result).toEqual({ kind: 'sent' });
    expect(readThread(gone.store, 'p-1', 'trainer')).toEqual([]);
  });

  it('forgets what this launch showed', async () => {
    const { turns, open, base } = setup();
    await turns.send({ ...base, text: 'I want to kill myself', open: open([END]) });
    turns.forget();
    expect(turns.turn('trainer').passing).toEqual([]);
  });
});

describe('the pint press', () => {
  it('keeps the fixed line, then Auto’s reply, with the quick replies under it', async () => {
    const { store, turns, open } = setup();
    let told = 0;
    turns.subscribe(() => (told += 1));
    await turns.pint({
      personId: 'p-1',
      live: ALWAYS_LIVE,
      open: open(['0:"Ten minutes first."\n', END]),
    });
    await flush();
    expect(readThread(store, 'p-1', 'auto').map((entry) => entry.kind)).toEqual([
      'tapped',
      'coach',
    ]);
    expect(turns.turn('auto').quickReplies).toBe(true);
    expect(told).toBeGreaterThan(0);
  });

  it('offers no quick replies under a reply held back', async () => {
    const { turns, open } = setup();
    await turns.pint({
      personId: 'p-1',
      live: ALWAYS_LIVE,
      open: open(['0:"Have a beer, Bob."\n', END]),
    });
    await flush();
    expect(turns.turn('auto').quickReplies).toBe(false);
  });
});
