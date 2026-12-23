// The messages between the iPhone and the watch against the contract's examples (src/watch/contract,
// docs/watch-link.md): every message is read and written back the same, every one that must be refused
// is, for the reason given, and what a side does with one it could read is the same on both. The
// watch's Swift reads these same files (targets/watch/Core/Tests/FourteenCoreTests).

import { describe, expect, it } from 'vitest';

import { PlayerSchema } from '../../workouts/player';
import messages from '../contract/messages.json';
import refused from '../contract/refused.json';
import rules from '../contract/rules.json';
import {
  KINDS,
  LINK_KEY,
  LINK_VERSION,
  makeMessage,
  pack,
  PACK_MOST,
  readMessage,
  RULES,
  TEXT_MOST,
  unpack,
  writeMessage,
  type Message,
  type Side,
} from '../messages';
import { HANDLED_MOST, initialToSend } from '../messages-bodies';
import {
  admit,
  ASK_LATE_MS,
  ASK_WAIT_MS,
  FACTS_MOST,
  isLate,
  QUIET_DAYS_MOST,
  saysSomeoneElse,
  standing,
} from '../messages-rules';

const side = (from: string) => from as Side;
const named = (name: string) => {
  const found = messages.examples.find((each) => each.name === name);
  if (found === undefined) throw new Error(`no example is called "${name}"`);
  return found;
};
function readWhole(name: string): Message {
  const { from, message } = named(name);
  const read = readMessage(JSON.stringify(message), side(from));
  if (read.message === undefined) throw new Error(`"${name}" was dropped`);
  return read.message;
}

describe('every message of the contract', () => {
  it('has an example, of every kind and from every side that sends it', () => {
    const shown = new Set(messages.examples.map(({ from, message }) => `${from} ${message.kind}`));
    const sent = KINDS.flatMap((kind) => RULES[kind].from.map((from) => `${from} ${kind}`));
    expect([...shown].sort()).toEqual([...sent].sort());
  });

  it.each(messages.examples)('$name: is read, and written the same', ({ from, message }) => {
    const { message: read } = readMessage(JSON.stringify(message), side(from));
    expect(read).toEqual(message);
    const text = writeMessage(read as Message, side(from));
    expect(JSON.parse(text ?? 'null')).toEqual(message);
  });
});

describe('what must be refused', () => {
  it.each(refused.messages)('$name', ({ from, message, why, kind, ...rest }) => {
    const pad = 'pad' in rest ? Number(rest.pad) : 0;
    const read = readMessage(JSON.stringify(message) + ' '.repeat(pad), side(from));
    expect(read.message).toBeUndefined();
    expect(read.dropped).toMatchObject({ kind, why });
  });

  it.each(refused.texts)('$name', ({ from, text, why, kind }) => {
    expect(readMessage(text, side(from)).dropped).toEqual({ kind, why, mark: null });
  });

  it('is only a size that is wrong where a pad makes it so', () => {
    const padded = refused.messages.filter((each) => 'pad' in each);
    expect(padded.length).toBeGreaterThan(0);
    for (const { from, message } of padded) {
      expect(readMessage(JSON.stringify(message), side(from)).dropped).toBeUndefined();
    }
  });

  it('says a kind and why, and never a word of what was dropped', () => {
    const { from, message } = named('a note, on an ordinary evening');
    const { dropped } = readMessage(JSON.stringify({ ...message, words: 'x' }), side(from));
    expect(Object.keys(dropped ?? {}).sort()).toEqual(['kind', 'mark', 'why']);
    const unknown = readMessage('{"v":1,"kind":"The lads"}', 'phone').dropped;
    expect(unknown?.kind).toBe('unknown');
  });

  it.each([undefined, null, 7, {}, ['{}']])('takes only a text: %s', (value) => {
    expect(readMessage(value, 'watch').dropped?.why).toBe('json');
  });
});

describe('a clear is obeyed whatever its version', () => {
  it.each(rules.clears)('$name', ({ message, mark }) => {
    const read = readMessage(JSON.stringify(message), 'phone').message;
    expect(read).toMatchObject({ v: LINK_VERSION, kind: 'clear', mark, body: {} });
  });
});

describe('writing', () => {
  const stamp = { id: 'a1b2c3d4e5f6a7b8', mark: 'ffffffffffffffff', at: 1 };

  it('keeps only the fields named: a kilo handed in goes nowhere', () => {
    const state = readWhole('a workout just started on the iPhone') as Extract<
      Message,
      { kind: 'state' }
    >;
    const heavier = {
      ...state,
      person: 'Tom',
      body: { ...state.body, player: { ...state.body.player, kilos: 60 }, heartRate: 141 },
    };
    expect(JSON.parse(writeMessage(heavier, 'phone') ?? '')).toEqual(state);
  });

  it('answers null for what the other side would drop', () => {
    const act = { run: stamp.id, action: 'done', step: null } as const;
    expect(writeMessage(makeMessage('act', stamp, act), 'watch')).toBeNull();
    const dry = { day: '2027-02-01', answer: 'dry' } as const;
    expect(writeMessage(makeMessage('dry', stamp, dry), 'watch')).not.toBeNull();
    expect(writeMessage(makeMessage('dry', stamp, dry), 'phone')).toBeNull();
    expect(writeMessage(makeMessage('dry', { ...stamp, mark: null }, dry), 'watch')).toBeNull();
  });

  it('carries the player as the player’s own schema has it', () => {
    const states = messages.examples.filter((each) => 'player' in each.message.body);
    expect(states.length).toBeGreaterThan(0);
    for (const { message } of states) {
      const { player } = message.body as unknown as { player: unknown };
      expect(PlayerSchema.parse(player)).toEqual(player);
    }
  });

  it('has room for the longest workout there can be', () => {
    const long = (most: number) => '\u{1F3CB}'.repeat(most);
    const move = { name: long(60), reps: 100, seconds: null, rest: 300, note: long(140) };
    const part = (name: string) => ({ part: name, rounds: 10, moves: Array(12).fill(move) });
    const parts = ['warm_up', 'main', 'cool_down'].map(part);
    const kit = Array(6).fill(long(30));
    const workout = { kind: 'workout', title: long(60), minutes: 120, kit, parts };
    const state = readWhole('a workout just started on the iPhone');
    const last = 8_640_000_000_000_000;
    const player = {
      ...(state.body as { player: object }).player,
      itemId: 'x'.repeat(200),
      workout,
      index: 720,
      startedAt: last,
      touchedAt: last,
      pausedMs: last,
      finishedAt: last,
      skipped: Array.from({ length: 360 }, (_, at) => at * 2),
      programme: { id: 'x'.repeat(200), session: 999, weeks: 99 },
    };
    const full = { ...state, body: { ...state.body, player } } as Message;
    const text = writeMessage(full, 'phone');
    expect(text).not.toBeNull();
    // both ways the system may hold a text stay under the 65,536 bytes measured for a message
    expect(Buffer.byteLength(text ?? '', 'utf8')).toBeLessThan(60_000);
    expect(Buffer.byteLength(text ?? '', 'utf16le')).toBeLessThan(60_000);
  });
});

describe('what a side does with one it could read', () => {
  it.each(rules.admissions)('$name', ({ of, holding, admission }) => {
    expect(admit(readWhole(of), holding)).toBe(admission);
  });

  it.each(rules.strangers)('$name', ({ message, holding, clears }) => {
    const { dropped } = readMessage(JSON.stringify(message), 'phone');
    expect(dropped).toBeDefined();
    if (dropped) expect(saysSomeoneElse(dropped, holding)).toBe(clears);
  });

  it.each(rules.claims)('$name', ({ held, got, stands }) => {
    expect(standing(held, got)).toBe(stands);
    const other = { held: 'got', got: 'held', same: 'same' }[stands];
    expect(standing(got, held)).toBe(other);
  });

  it.each(rules.late)('an Ask read $name', ({ at, now, late }) => {
    expect(isLate({ at }, now)).toBe(late);
  });
});

describe('the figures both sides hold', () => {
  it('are the contract’s', () => {
    expect(rules).toMatchObject({ version: LINK_VERSION, key: LINK_KEY, kinds: RULES });
    expect(Object.keys(rules.kinds)).toEqual([...KINDS]);
    expect(rules.limits).toEqual({
      textMost: TEXT_MOST,
      packMost: PACK_MOST,
      askLateMs: ASK_LATE_MS,
      askWaitMs: ASK_WAIT_MS,
      factsMost: FACTS_MOST,
      handledMost: HANDLED_MOST,
      quietDaysMost: QUIET_DAYS_MOST,
    });
  });

  it('name every fact the watch may be keeping, and wait longer than an Ask may be acted on', () => {
    expect(HANDLED_MOST).toBeGreaterThan(FACTS_MOST);
    expect(ASK_WAIT_MS).toBeGreaterThan(ASK_LATE_MS);
  });
});

describe('the pack handed to WatchConnectivity', () => {
  it('is texts under one key, so no null crosses and no field is written over', () => {
    expect(pack(['a', 'b'])).toEqual({ fourteen: ['a', 'b'] });
    expect(unpack({ fourteen: ['a', 'b'], id: 'the library’s own' })).toEqual(['a', 'b']);
  });

  it('is read as nothing when it is not ours', () => {
    for (const payload of [null, {}, { fourteen: 'a' }, { fourteen: [1] }, { note: ['a'] }]) {
      expect(unpack(payload)).toEqual([]);
    }
    expect(unpack(pack(['a', 'b', 'c', 'd']))).toEqual([]);
  });
});

describe('a member’s initial', () => {
  it('is one letter, however the name is written, and never the name', () => {
    expect(['Tom', 'élan', '  bob', 'ßeta', '7ers', '한결'].map(initialToSend)).toEqual([
      'T',
      'É',
      'B',
      'S',
      '7',
      '한',
    ]);
    expect(['', '   ', '\u200b'].map(initialToSend)).toEqual(['?', '?', '?']);
  });
});
