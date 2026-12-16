// The widget note (US-308): its fields, listed here so a new one fails until it is looked at; the
// note made from Today, the boards and the group's name, and nothing else; what "Your week" shows,
// and "Open Fourteen" on a later day, with no note, and after the note is cleared; and the writer,
// which leaves a note only when it changed and never throws or logs one.

import { afterEach, describe, expect, it, vi } from 'vitest';

import { boards } from '../../boards/__tests__/fixtures';
import { logger } from '../../lib/logger';
import { today } from '../../today/__tests__/fixtures';
import { noteFrom, weekWidgetView } from '../build';
import { parseNote, WidgetNoteSchema, type WidgetNote } from '../note';
import { createWidgetWriter } from '../store';
import { WIDGET_COPY } from '../strings';

const READ_AT = new Date(2027, 0, 17, 18, 4).getTime();
const SAME_DAY = new Date(2027, 0, 17, 22, 30);
const NEXT_DAY = new Date(2027, 0, 18, 0, 1);

const note = (overrides: Partial<Parameters<typeof noteFrom>[0]> = {}): WidgetNote =>
  noteFrom({
    today: today(),
    boards: boards(),
    groupName: 'January, lads',
    look: 'racing-green',
    readAt: READ_AT,
    ...overrides,
  });

afterEach(() => vi.restoreAllMocks());

describe('the note’s fields', () => {
  it('are these, and only these: a new field is looked at before it reaches a home screen', () => {
    expect(Object.keys(WidgetNoteSchema.shape).sort()).toEqual(
      [
        'asOf',
        'crown',
        'day',
        'group',
        'groupBars',
        'look',
        'sessions',
        'trainedToday',
        'v',
        'week',
      ].sort(),
    );
    expect(Object.keys(note()).sort()).toEqual(Object.keys(WidgetNoteSchema.shape).sort());
  });

  it('carry no dry answer, streak, slip, message, weight or other member but the crown’s', () => {
    const json = JSON.stringify(note());
    for (const word of [
      'dry"',
      'streak',
      'answer',
      'forfeit',
      'weight',
      'pint',
      'Declan',
      'Sean',
    ]) {
      expect(json).not.toContain(word);
    }
  });

  it('refuses anything that is not a whole note of this version', () => {
    expect(parseNote(JSON.stringify(note()))).toEqual(note());
    expect(parseNote(JSON.stringify({ ...note(), v: 2 }))).toBeNull();
    expect(parseNote(JSON.stringify({ ...note(), extra: 1 }))).toBeNull();
    expect(parseNote('not json')).toBeNull();
    expect(parseNote(null)).toBeNull();
  });
});

describe('the note, from what the phone holds', () => {
  it('takes the score, sessions, bars and the count who trained from Today', () => {
    expect(note()).toEqual({
      v: 1,
      day: '2027-01-17',
      asOf: new Date(READ_AT).toISOString(),
      look: 'racing-green',
      group: 'January, lads',
      week: { score: 10, outOf: 14 },
      sessions: { done: 3, target: 3 },
      trainedToday: 3,
      groupBars: { sessions: { done: 41, target: 65 }, dryDays: { done: 77, target: 155 } },
      crown: [{ name: 'Bob', you: false }],
    });
  });

  it('is for the phone’s day, whatever the group’s clock says', () => {
    const ahead = note({ today: today({ date: '2027-01-18' }) });
    expect(ahead.day).toBe('2027-01-17');
    expect(weekWidgetView(ahead, SAME_DAY).kind).toBe('week');
    expect(weekWidgetView(ahead, NEXT_DAY).kind).toBe('open');
  });

  it('says nothing of the crown until the boards are read, and no week outside one', () => {
    expect(note({ boards: undefined }).crown).toBeNull();
    const none = note({ today: today({ week: null }) });
    expect(none.week).toBeNull();
    expect(none.sessions).toBeNull();
  });

  it('cuts a long group name, and names the app when the group’s name is not held', () => {
    expect(note({ groupName: 'x'.repeat(90) }).group).toHaveLength(40);
    expect(note({ groupName: null }).group).toBe('Fourteen');
  });
});

describe('“Your week”', () => {
  it('shows the note on its day', () => {
    const view = weekWidgetView(note(), SAME_DAY);
    expect(view).toMatchObject({
      kind: 'week',
      group: 'January, lads',
      score: '10 of 14',
      sessions: '3 of 3 sessions',
      trained: '3 trained today',
      asOf: 'as of 18:04',
      crown: 'Crown: Bob',
    });
    expect(view.a11y).toBe(
      'January, lads. This week 10 of 14. 3 of 3 sessions. 3 trained today. as of 18:04.',
    );
  });

  it('says “Open Fourteen” on a later day, with no note, and after the note is gone', () => {
    const open = { kind: 'open', line: WIDGET_COPY.openApp, a11y: WIDGET_COPY.openA11y };
    expect(weekWidgetView(note(), NEXT_DAY)).toEqual(open);
    expect(weekWidgetView(null, SAME_DAY)).toEqual(open);
    expect(WIDGET_COPY.openApp).toBe('Open Fourteen');
  });

  it('names you as “you” when you hold the crown, and leaves the crown out when unknown', () => {
    const yours = boards({
      people: boards().people.map((person) => ({ ...person, holdsCrown: person.you })),
    });
    expect(weekWidgetView(note({ boards: yours }), SAME_DAY)).toMatchObject({
      crown: 'Crown: you',
    });
    expect(weekWidgetView(note({ boards: undefined }), SAME_DAY)).toMatchObject({ crown: null });
  });
});

describe('the writer', () => {
  const shelf = () => ({ put: vi.fn<(json: string) => void>(), clear: vi.fn<() => void>() });

  it('leaves a note only when it changed', () => {
    const port = shelf();
    const writer = createWidgetWriter(port);
    writer.write(note());
    writer.write(note());
    expect(port.put).toHaveBeenCalledTimes(1);
    writer.write(note({ look: 'classic' }));
    expect(port.put).toHaveBeenCalledTimes(2);
    expect(parseNote(port.put.mock.calls[1]?.[0])).toMatchObject({ look: 'classic' });
  });

  it('after a clear, leaves the same note again (a new sign-in)', () => {
    const port = shelf();
    const writer = createWidgetWriter(port);
    writer.write(note());
    writer.clear();
    writer.write(note());
    expect(port.clear).toHaveBeenCalledTimes(1);
    expect(port.put).toHaveBeenCalledTimes(2);
  });

  it('never throws, and logs the class only, never the note', () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const writer = createWidgetWriter({
      put: () => {
        throw new TypeError('January, lads');
      },
      clear: () => {
        throw new RangeError('January, lads');
      },
    });
    expect(() => writer.write(note())).not.toThrow();
    expect(() => writer.clear()).not.toThrow();
    expect(warn.mock.calls.map((call) => call[1])).toEqual(['TypeError', 'RangeError']);
    expect(JSON.stringify(warn.mock.calls)).not.toContain('lads');
  });
});
