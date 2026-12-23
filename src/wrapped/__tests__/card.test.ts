// The picture of the week (card.ts, words.ts): every field it may hold, listed here so a new one
// fails until it is looked at; one test a row of PRD-004's table, with each switch off; nothing of
// another member's, of which day was dry, or of anything that stays the person's; and what it says
// to VoiceOver and TalkBack, which is only what is drawn.

import { describe, expect, it } from 'vitest';

import { boards } from '../../boards/__tests__/fixtures';
import { SHARING_FIRST, type Sharing } from '../../sharing/schemas';
import { today } from '../../today/__tests__/fixtures';
import type { Week } from '../../today/schemas';
import { nothingToShow, WrappedCardSchema, wrappedCardOf, type WrappedInput } from '../card';
import { pictureLabel } from '../words';

const point = (week: number, score: number) => ({
  week,
  score,
  outOf: 14,
  total: score,
  points: { dryDays: 5, checkIns: 3, target: 2 },
  sessions: 3,
  sessionsTarget: 3,
  dryDays: 5,
  doingDry: true,
});

const HISTORY = {
  weeks: [
    { number: 1, startsOn: '2027-01-01', endsOn: '2027-01-03', final: true },
    { number: 2, startsOn: '2027-01-04', endsOn: '2027-01-10', final: true },
    { number: 3, startsOn: '2027-01-11', endsOn: '2027-01-17', final: false },
  ],
  people: [
    { memberId: 'm-2', you: false, weeks: [point(1, 4), point(2, 13), point(3, 13)] },
    { memberId: 'm-1', you: true, weeks: [point(1, 3), point(3, 10)] },
  ],
  bests: { weekScore: 10, sessionsInAWeek: 4, dryStreak: 9 },
};

/** The boards with the person holding the crown, or with other changes to their own row. */
const held = (own: Record<string, unknown> = { holdsCrown: true }) =>
  boards({
    history: HISTORY,
    people: boards().people.map((person) =>
      person.you ? { ...person, ...own } : { ...person, holdsCrown: false },
    ),
  });

const WEEK = today().week as Week;
const sharing = (changes: Partial<Sharing> = {}): Sharing => ({ ...SHARING_FIRST, ...changes });

const card = (changes: Partial<WrappedInput> = {}) =>
  wrappedCardOf({
    week: WEEK,
    doingDry: true,
    boards: held(),
    sharing: sharing(),
    finished: true,
    groupName: 'January, lads',
    showGroup: true,
    ...changes,
  });

describe('the picture’s fields', () => {
  it('are these, and only these: a new field is looked at before it leaves the phone', () => {
    expect(Object.keys(WrappedCardSchema.shape).sort()).toEqual(
      ['crown', 'dryDays', 'finished', 'group', 'race', 'score', 'sessions'].sort(),
    );
    expect(WrappedCardSchema.parse(card())).toEqual(card());
    expect(WrappedCardSchema.safeParse({ ...card(), streak: 4 }).success).toBe(false);
    const sessions = { ...card().sessions, types: ['run'] };
    expect(WrappedCardSchema.safeParse({ ...card(), sessions }).success).toBe(false);
  });

  it('hold the server’s own figures, with everything shared', () => {
    expect(card()).toEqual({
      finished: true,
      score: { score: 10, outOf: 14 },
      sessions: { count: 3, days: [true, false, true, false, false, true, false] },
      dryDays: 6,
      crown: true,
      race: [3, null, 10],
      group: 'January, lads',
    });
  });

  it('name no other member and no day that was dry or not', () => {
    const said = `${JSON.stringify(card())} ${pictureLabel(card())}`;
    for (const name of ['Tom', 'Bob', 'Sean', 'Declan', 'Mick', 'drink', 'streak', 'forfeit']) {
      expect(said).not.toContain(name);
    }
    // Bob's line is 4, 13, 13: only the person's own is here
    expect(card().race).not.toContain(13);
    expect(card().race).not.toContain(4);
  });
});

describe('each figure only while the group sees it', () => {
  const noCheckIns = card({ sharing: sharing({ checkIns: false }) });
  const noDryDays = card({ sharing: sharing({ dryDays: false }) });

  it('the week score: both switches', () => {
    expect(noCheckIns.score).toBeNull();
    expect(noDryDays.score).toBeNull();
    expect(pictureLabel(noDryDays)).not.toContain('Week score');
  });

  it('sessions, and the days trained: check-ins', () => {
    expect(noCheckIns.sessions).toBeNull();
    expect(noDryDays.sessions?.count).toBe(3);
    expect(pictureLabel(noCheckIns)).not.toContain('session');
  });

  it('dry days: the dry days’ switch, and only for a person doing them', () => {
    expect(noDryDays.dryDays).toBeNull();
    expect(noCheckIns.dryDays).toBe(6);
    expect(card({ doingDry: false }).dryDays).toBeNull();
    expect(pictureLabel(noDryDays)).not.toContain('dry');
  });

  it('the crown: on the score board, and holding it', () => {
    expect(noCheckIns.crown).toBe(false);
    expect(noDryDays.crown).toBe(false);
    expect(card({ boards: held({ holdsCrown: true, onScoreBoard: false }) }).crown).toBe(false);
    expect(card({ boards: held({ holdsCrown: false }) }).crown).toBe(false);
  });

  it('the season’s line: on the score board, from the second week scored', () => {
    expect(noCheckIns.race).toBeNull();
    expect(noDryDays.race).toBeNull();
    expect(card({ boards: held({ onScoreBoard: false }) }).race).toBeNull();
    const first = { ...HISTORY, people: [{ memberId: 'm-1', you: true, weeks: [point(3, 10)] }] };
    expect(card({ boards: boards({ history: first }) }).race).toBeNull();
    expect(card({ boards: boards() }).race).toBeNull();
  });

  it('the group’s name: until the person turns it off', () => {
    expect(card({ showGroup: false }).group).toBeNull();
    expect(pictureLabel(card({ showGroup: false }))).not.toContain('lads');
    expect(card({ groupName: undefined }).group).toBeNull();
  });
});

describe('nothing to show, and boards that are not this week’s', () => {
  it('both switches off, or stepped back: nothing', () => {
    const off = card({ sharing: sharing({ checkIns: false, dryDays: false }) });
    const back = card({ sharing: sharing({ steppedBack: true }) });
    expect(nothingToShow(off)).toBe(true);
    expect(nothingToShow(back)).toBe(true);
    expect(back).toMatchObject({ crown: false, race: null });
    expect(nothingToShow(card())).toBe(false);
  });

  it('no boards held, or an earlier week’s: their figures are left out, Today’s stay', () => {
    const earlier = boards({
      week: { number: 2, startsOn: '2027-01-04', endsOn: '2027-01-10', final: true },
      history: HISTORY,
    });
    for (const without of [card({ boards: undefined }), card({ boards: earlier })]) {
      expect(without).toMatchObject({ dryDays: null, crown: false, race: null });
      expect(without.score).toEqual({ score: 10, outOf: 14 });
    }
  });

  it('a short first week has its seven places, the days before it unlit', () => {
    const week: Week = {
      ...WEEK,
      startsOn: '2027-01-01',
      endsOn: '2027-01-03',
      outOf: 6,
      sessions: { done: 1, target: 1, met: true },
      days: [
        { date: '2027-01-01', dry: 'dry', session: false, source: null },
        { date: '2027-01-02', dry: 'dry', session: true, source: 'manual' },
        { date: '2027-01-03', dry: 'dry', session: false, source: null },
      ],
    };
    const { sessions } = card({ week, boards: undefined });
    expect(sessions?.days).toEqual([false, false, false, false, false, true, false]);
  });
});

describe('what VoiceOver and TalkBack hear', () => {
  it('is the whole picture, in words', () => {
    expect(pictureLabel(card())).toBe(
      'My week, wrapped. Week score 10 of 14. 3 sessions: Monday, Wednesday, Saturday. 6 dry days. ' +
        'Holds the crown. Week scores this season: 3, no score, 10. January, lads. Fourteen. ' +
        'Powered by Automatos AI.',
    );
    expect(pictureLabel(card({ finished: false }))).toMatch(/^My week so far\./);
  });
});
