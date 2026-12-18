// The league's table from its teams' days (leagues/score.ts), with records made by hand: the week score
// of a team, the ranks, the crowns, and what groups on other clocks or in other seasons do to it.
// Monday 4 January 2027 is the first week; Lisbon is at UTC+0.

import { describe, expect, it } from 'vitest';

import { standingWords } from '../words.js';
import { leagueStateOf, leagueTableOf, mondaysOf, weekFinal, type LeagueInput, type LeagueTable, type TeamInput } from '../score.js';
import { allDry, at, january, JANUARY, LISBON, personOf, type PersonParts } from '../../scoring/__tests__/support/records.js';

const LEAGUE = { firstMonday: '2027-01-04', weeks: 4 } as const;
const WEEK_ONE = january(4, 10);

/** Everything there is to score in the first week: 7 dry, 5 of 5 sessions, the target met: 14 of 14. */
const full = (memberId: string, days = WEEK_ONE): PersonParts => ({ memberId, dry: allDry(days), sessions: days.slice(0, 5) });
/** Seven dry days and no session: 7 of 14. */
const half = (memberId: string, days = WEEK_ONE): PersonParts => ({ memberId, dry: allDry(days) });

type TeamParts = Readonly<{ people?: readonly PersonParts[]; zone?: string; seasons?: TeamInput['seasons']; shares?: Readonly<{ checkIns: boolean; dryDays: boolean }> }>;

const teamOf = (teamId: string, parts: TeamParts = {}): TeamInput => ({
  teamId,
  name: `Team ${teamId}`,
  zone: parts.zone ?? LISBON,
  seasons: parts.seasons ?? [JANUARY],
  people: (parts.people ?? []).map((person) => ({ ...personOf(person), ...(parts.shares === undefined ? {} : { shares: parts.shares }) })),
});

const tableAt = (now: Date, teams: readonly TeamInput[], dates: Partial<LeagueInput> = {}): LeagueTable => leagueTableOf({ ...LEAGUE, ...dates, now, teams });
const scoresOf = (table: LeagueTable, teamId: string): (number | null)[] =>
  table.teams.find((team) => team.teamId === teamId)?.weeks.map((week) => week.score) ?? [];

const FINAL = at('2027-01-11', '12:00');

describe("a team's week score", () => {
  it('is the mean of its counted members, each on a scale of 14: 7 of 14 and 14 of 14 make 10.5', () => {
    const table = tableAt(at('2027-01-10', '22:00'), [teamOf('a', { people: [half('m1'), full('m2')] })]);
    expect(scoresOf(table, 'a')).toEqual([105]);
  });

  it("puts a shorter run of days on the same scale, so someone who joined on Thursday isn't behind for it", () => {
    const late = january(7, 10);
    const thursday = { ...full('m1', late), joinedOn: '2027-01-07' };
    const table = tableAt(at('2027-01-10', '22:00'), [teamOf('a', { people: [thursday, full('m2')] })]);
    expect(scoresOf(table, 'a')).toEqual([140]);
  });

  it('is none with fewer than two counted members who have days in it, and adds 0', () => {
    const joinsLater = { ...full('m2'), joinedOn: '2027-01-11' };
    const table = tableAt(at('2027-01-12'), [teamOf('a', { people: [full('m1'), joinsLater] }), teamOf('b', { people: [full('m3')] }), teamOf('c')]);
    expect(scoresOf(table, 'a')[0]).toBeNull();
    expect(scoresOf(table, 'b')).toEqual([null, null]);
    expect(table.teams.map((team) => team.total)).toEqual([0, 0, 0]);
  });

  it('leaves out, past weeks included, a member who is off the score board', () => {
    const seen = teamOf('a', { people: [full('m1'), full('m2')] });
    const off = { ...seen, people: seen.people.map((person, index) => (index === 0 ? { ...person, shares: { checkIns: true, dryDays: false } } : person)) };
    expect(scoresOf(tableAt(at('2027-01-20'), [seen]), 'a')[0]).toBe(140);
    expect(scoresOf(tableAt(at('2027-01-20'), [off]), 'a')[0]).toBeNull();
  });

  it("uses the season holding the week's Sunday when two seasons share it, and the one there is when one does", () => {
    const first = { ...JANUARY, startsOn: '2027-01-01', endsOn: '2027-01-06' };
    const second = { ...JANUARY, startsOn: '2027-01-08', endsOn: '2027-02-28' };
    // All seven days dry: the second season's part of the week is Friday to Sunday, 3 dry of 8.
    const people = [half('m1'), half('m2')];
    const shared = tableAt(at('2027-01-10', '22:00'), [teamOf('a', { people, seasons: [second, first] })]);
    expect(scoresOf(shared, 'a')).toEqual([Math.round((3 / 8) * 140)]);
    const ended = tableAt(at('2027-01-12'), [teamOf('a', { people, seasons: [first] })]);
    expect(scoresOf(ended, 'a')).toEqual([Math.round((3 / 8) * 140), null]);
  });

  it('is none outside every season: before one that is to come, and after one that has ended', () => {
    const people = [full('m1'), full('m2')];
    const toCome = teamOf('a', { people, seasons: [{ ...JANUARY, startsOn: '2027-01-18' }] });
    const over = teamOf('b', { people, seasons: [{ ...JANUARY, startsOn: '2026-12-01', endsOn: '2027-01-03' }] });
    const none = teamOf('c', { people, seasons: [] });
    const table = tableAt(at('2027-01-12'), [toCome, over, none]);
    for (const teamId of ['a', 'b', 'c']) expect(scoresOf(table, teamId)).toEqual([null, null]);
  });
});

describe('the table', () => {
  it('ranks by the total of the figures shown, a tie sharing a rank (1, 1, 3), in name order', () => {
    const table = tableAt(at('2027-01-10', '22:00'), [
      teamOf('c', { people: [half('m1'), half('m2')] }),
      teamOf('b', { people: [full('m3'), full('m4')] }),
      teamOf('a', { people: [full('m5'), full('m6')] }),
    ]);
    expect(table.teams.map(({ teamId, rank, total }) => [teamId, rank, total])).toEqual([['a', 1, 140], ['b', 1, 140], ['c', 3, 70]]);
  });

  it('gives every team the same weeks, begun on the first clock to reach them', () => {
    // 11:00 UTC on Sunday: Monday the 11th has begun in Kiritimati (UTC+14), not in Lisbon.
    const table = tableAt(at('2027-01-10', '11:00'), [teamOf('a', { people: [full('m1'), full('m2')] }), teamOf('b', { zone: 'Pacific/Kiritimati' })]);
    expect(table.teams.map((team) => team.weeks.map(({ week }) => week))).toEqual([['2027-01-04', '2027-01-11'], ['2027-01-04', '2027-01-11']]);
    expect(scoresOf(table, 'a')).toEqual([140, null]);
  });

  it('is before until the first Monday on any clock, and ended when its last week is final on every one', () => {
    expect(leagueStateOf(LEAGUE, [LISBON, 'America/New_York'], at('2027-01-03', '23:59'))).toBe('before');
    expect(leagueStateOf(LEAGUE, [LISBON, 'America/New_York'], at('2027-01-04', '00:00'))).toBe('running');
    expect(leagueStateOf(LEAGUE, [LISBON, 'America/New_York'], at('2027-02-01', '12:00'))).toBe('running');
    expect(leagueStateOf(LEAGUE, [LISBON, 'America/New_York'], at('2027-02-01', '17:00'))).toBe('ended');
    expect(mondaysOf(LEAGUE)).toEqual(['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25']);
    expect(weekFinal('2027-01-04', [], FINAL)).toBe(false);
  });
});

describe('the league crown', () => {
  const full2 = (one: string, two: string) => ({ people: [full(one), full(two)] });

  it('goes to the top team score of a final week, a tie sharing it, and waits for the last clock', () => {
    const tied = [teamOf('b', full2('m1', 'm2')), teamOf('a', full2('m3', 'm4')), teamOf('c', { people: [half('m5'), half('m6')] })];
    expect(tableAt(at('2027-01-11', '11:59'), tied).crowns).toEqual([]);
    const table = tableAt(FINAL, tied);
    expect(table.crowns).toEqual([{ week: '2027-01-04', teams: ['a', 'b'] }]);
    expect(table.teams.map(({ teamId, crowns }) => [teamId, crowns])).toEqual([['a', 1], ['b', 1], ['c', 0]]);
    const withNewYork = [...tied, teamOf('d', { zone: 'America/New_York' })];
    expect(tableAt(FINAL, withNewYork).crowns).toEqual([]);
    expect(tableAt(at('2027-01-11', '17:00'), withNewYork).crowns).toHaveLength(1);
  });

  it('is nobody’s in a week no team scored in, or with one team in the league', () => {
    expect(tableAt(FINAL, [teamOf('a'), teamOf('b')]).crowns).toEqual([]);
    expect(tableAt(FINAL, [teamOf('a', { people: [{ memberId: 'm1' }, { memberId: 'm2' }] }), teamOf('b')]).crowns).toEqual([]);
    expect(tableAt(FINAL, [teamOf('a', full2('m1', 'm2'))]).crowns).toEqual([]);
  });
});

describe("the round-up's fact", () => {
  const sunday = at('2027-01-10', '19:30');
  const lead = teamOf('a', { people: [full('m1'), full('m2')] });
  const behind = teamOf('b', { people: [half('m3'), half('m4')] });

  it('says where the group stands, in words, with no figure and no date', () => {
    const table = tableAt(sunday, [lead, behind]);
    expect(standingWords(table, 'a')).toBe('The group leads the league.');
    expect(standingWords(table, 'b')).toBe('The group is behind the group "Team a" in the league.');
    const level = tableAt(sunday, [lead, { ...lead, teamId: 'c', name: 'Team c' }]);
    expect(standingWords(level, 'a')).toBe('The group shares the lead of the league.');
  });

  it("says nothing with one team, before it starts, once it has ended, while nobody has scored, or of another's", () => {
    expect(standingWords(tableAt(sunday, [lead]), 'a')).toBeNull();
    expect(standingWords(tableAt(at('2027-01-03'), [lead, behind]), 'a')).toBeNull();
    expect(standingWords(tableAt(at('2027-02-02'), [lead, behind]), 'a')).toBeNull();
    expect(standingWords(tableAt(sunday, [teamOf('a'), teamOf('b')]), 'a')).toBeNull();
    expect(standingWords(tableAt(sunday, [lead, behind]), 'z')).toBeNull();
  });
});
