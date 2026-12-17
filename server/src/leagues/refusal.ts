// A league change refused for a reason the app is told (routes/leagues.ts answers each with its code).
// A code that never existed, has passed its 7 days, is of a league nobody plays any more, or is of one
// whose owner took this group out, is one reason: `league_not_found`.

export type LeagueRefusalReason =
  | 'no_group'
  | 'owner_only'
  | 'in_league'
  | 'no_league'
  | 'league_not_found'
  | 'league_full'
  | 'league_started'
  | 'team_not_found'
  | 'own_team';

export class LeagueRefusal extends Error {
  readonly reason: LeagueRefusalReason;

  constructor(reason: LeagueRefusalReason) {
    super(`Refused: ${reason}.`);
    this.name = 'LeagueRefusal';
    this.reason = reason;
  }
}
