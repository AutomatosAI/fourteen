// Boards' parameters when something opens its League view (a tap on a league crown's push, Group
// settings' row): `view` names it and `at` the occasion, so a second tap opens it again. Read from the
// router's params, which may be missing or repeated; anything else is Boards as it was. Pure.

export type BoardsView = 'group' | 'league';

type Params = Readonly<Record<string, string | string[] | undefined>>;

const LEAGUE: BoardsView = 'league';
const one = (value: string | string[] | undefined) =>
  typeof value === 'string' && value !== '' ? value : null;

/** The occasion the League view was opened on; null when Boards was opened by hand. */
export function leagueOpenedAt(params: Params): string | null {
  return one(params['view']) === LEAGUE ? one(params['at']) : null;
}

export function leagueParams(at: string): Readonly<Record<string, string>> {
  return { view: LEAGUE, at };
}
