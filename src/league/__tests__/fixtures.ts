// A league as docs/api.md's example has it, with ids: the group's own team first, the other with
// no score in its second week.

import type { League, Team } from '../schemas';

export const FIRST_WEEK = '2027-01-04';
export const SECOND_WEEK = '2027-01-11';

export const OURS: Team = {
  teamId: 't-ours',
  name: 'Lisbon Runners',
  you: true,
  total: 19.8,
  rank: 1,
  crowns: 1,
  weeks: [
    { week: FIRST_WEEK, score: 10.5 },
    { week: SECOND_WEEK, score: 9.3 },
  ],
};

export const THEIRS: Team = {
  teamId: 't-theirs',
  name: 'The Other Floor',
  you: false,
  total: 8,
  rank: 2,
  crowns: 0,
  weeks: [
    { week: FIRST_WEEK, score: 8 },
    { week: SECOND_WEEK, score: null },
  ],
};

export const LEAGUE: League = {
  id: 'l-1',
  name: 'Office Cup',
  weeks: 4,
  firstWeek: FIRST_WEEK,
  state: 'running',
  runs: true,
  code: 'K7M2QX',
  teams: [OURS, THEIRS],
  crowns: [{ week: FIRST_WEEK, teams: ['t-ours'] }],
};
