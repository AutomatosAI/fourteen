// The switcher and its sheet as plain data (switcher.ts; PRD-003 US-301): drawn only with two or
// more groups; the rows in the person's order with the one on screen and a dot named in words; the
// switcher's own dot only for news in a group not on screen; start and join, or at five the line
// saying why; Back from start or join; and the group a code was for after 409 already_in_group.

import { describe, expect, it } from 'vitest';

import type { MyGroup } from '../on-screen';
import { GROUPS_COPY } from '../strings';
import {
  addOffer,
  backFromAdding,
  groupToOpen,
  newsElsewhere,
  showsSwitcher,
  switcherRows,
} from '../switcher';

const group = (id: string, name: string, mark: string | null = null): MyGroup => ({
  id,
  name,
  role: 'member',
  mark,
});
const LADS = group('g-1', 'January, lads', 'm1');
const FAMILY = group('g-2', 'The family', 'm7');
const FIVE = ['a', 'b', 'c', 'd', 'e'].map((id) => group(id, `Group ${id}`));

describe('the switcher', () => {
  it('shows only with two or more groups: one group is as before', () => {
    expect(showsSwitcher([])).toBe(false);
    expect(showsSwitcher([LADS])).toBe(false);
    expect(showsSwitcher([LADS, FAMILY])).toBe(true);
  });

  it('lists the groups in order, the one on screen and the news said in words', () => {
    const rows = switcherRows([LADS, FAMILY], 'g-1', (one) => one.id === 'g-2');
    expect(rows.map((row) => row.name)).toEqual(['January, lads', 'The family']);
    expect(rows[0]).toMatchObject({ onScreen: true, news: false, summary: GROUPS_COPY.onScreen });
    expect(rows[1]).toMatchObject({ onScreen: false, news: true, summary: GROUPS_COPY.news });
  });

  it('says both when the group on screen has news, and nothing when neither', () => {
    const both = switcherRows([LADS], 'g-1', () => true);
    expect(both[0]?.summary).toBe(`${GROUPS_COPY.onScreen} · ${GROUPS_COPY.news}`);
    expect(switcherRows([FAMILY], 'g-1', () => false)[0]?.summary).toBeUndefined();
  });

  it('carries its own dot only for news in a group not on screen', () => {
    expect(newsElsewhere(switcherRows([LADS, FAMILY], 'g-1', (one) => one.id === 'g-2'))).toBe(
      true,
    );
    expect(newsElsewhere(switcherRows([LADS, FAMILY], 'g-1', (one) => one.id === 'g-1'))).toBe(
      false,
    );
  });
});

describe('another group', () => {
  it('offers start and join under five groups, and at five says why not', () => {
    expect(addOffer([LADS])).toEqual({ kind: 'offer' });
    expect(addOffer(FIVE.slice(0, 4))).toEqual({ kind: 'offer' });
    expect(addOffer(FIVE)).toEqual({ kind: 'full', line: GROUPS_COPY.atMost });
  });

  it('goes back to the Group place for a person already in a group, else to the choice', () => {
    expect(backFromAdding([LADS], '/start-or-join', '/group')).toBe('/group');
    expect(backFromAdding([], '/start-or-join', '/group')).toBe('/start-or-join');
  });

  it('after already_in_group offers the one group with the code’s name, never a guess', () => {
    expect(groupToOpen([LADS, FAMILY], 'The family')).toBe(FAMILY);
    expect(groupToOpen([LADS, FAMILY], 'Work')).toBeNull();
    expect(groupToOpen([LADS, FAMILY], undefined)).toBeNull();
    expect(groupToOpen([LADS, group('g-3', 'January, lads')], 'January, lads')).toBeNull();
  });
});
