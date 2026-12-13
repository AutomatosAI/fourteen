// The season's end (C-20; US-111): the title, the crowns in words, who owes the forfeit, and the
// bars met or not, all from the server's `end`; no shortfall or total worked out here.

import { describe, expect, it } from 'vitest';

import {
  crownHolders,
  crownLines,
  crownsTitle,
  endTitle,
  endsOnLine,
  finalTableLine,
  metWords,
  owesLine,
} from '../season-end';
import { boards, END } from './fixtures';

const ended = () =>
  boards({
    season: { state: 'ended', startsOn: '2027-01-01', endsOn: '2027-01-31', weeksSoFar: 5 },
    end: END,
  });

describe('the season’s end', () => {
  it('names the month', () => {
    const all = ended();
    expect(endTitle(all.season)).toBe('January’s done');
    expect(endsOnLine(all.season)).toBe('Season ends Sunday 31 January');
    expect(finalTableLine(all.season)).toBe('Final table, January.');
    expect(crownsTitle(all.season)).toBe('Crowns in January');
  });

  it('names the season when it is not one month', () => {
    const season = {
      state: 'ended' as const,
      startsOn: '2027-01-04',
      endsOn: '2027-02-14',
      weeksSoFar: 6,
    };
    expect(endTitle(season)).toBe('The season’s done');
    expect(finalTableLine(season)).toBe('Final table.');
    expect(crownsTitle(season)).toBe('Crowns this season');
  });

  it('lists each week’s crown, a shared one "each"', () => {
    expect(crownLines(ended())).toEqual(['Week 1: Bob, 12', 'Week 2: Bob and you, 13 each']);
  });

  it('lists who holds crowns in the final table’s order, won and shared apart', () => {
    expect(crownHolders(ended()).map((each) => [each.name, each.words])).toEqual([
      ['Bob', '2 crowns'],
      ['Sean', '1 crown'],
      ['You', '1 crown, shared'],
    ]);
  });

  it('names who owes the forfeit, a tie naming each', () => {
    const all = ended();
    expect(owesLine(all, END)).toBe('Mick owes the forfeit.');
    expect(owesLine(all, { ...END, lastPlace: ['m-5', 'm-4'] })).toBe(
      'Mick and Declan owe the forfeit.',
    );
    expect(owesLine(all, { ...END, lastPlace: ['m-1'] })).toBe('You owe the forfeit.');
    expect(owesLine(all, { ...END, lastPlace: ['m-5', 'm-1'] })).toBe(
      'Mick and you owe the forfeit.',
    );
    expect(owesLine(all, { ...END, forfeit: null })).toBe('Last place: Mick.');
    expect(owesLine(all, { ...END, lastPlace: [] })).toBeNull();
  });

  it('says met or not as the server says, never by how much', () => {
    expect(metWords(true)).toBe('Target met');
    expect(metWords(false)).toBe('Target not met');
  });
});
