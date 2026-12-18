-- Leagues and the group's goal (PRD-004 US-408, US-409 and US-410; docs/api.md, "Leagues" and "The
-- group's goal").
--
-- leagues: groups playing as teams for 4, 6 or 8 calendar weeks from first_monday, with the code the
--   other groups' owners join by (an invite's shape; it stops working at code_expires_at, or once
--   the first week is final). Which group runs it is not kept: it is the team that joined first
--   among those still in it (the maker's, until it leaves or its group goes).
-- league_teams: a group's place in a league under an id of its own, the only one another group is
--   ever sent. seq: the order the teams joined in. left_at: it left, or (removed) the league's owner took it out, and it may not join that
--   league again. moved_on_at: the league had ended and the group began or joined another, so the old
--   table keeps it. A group is in one league at a time (league_teams_one_current). joined_as is the
--   group's name on the line that told its joining.
-- league_counts: a member who said "Count me in" for their group's team; a new league asks again. It
--   goes with leaving the group, with the group leaving the league, and with delete all.
-- league_crowns: a league week whose crown has been given (or had none to give): the job's claim, so
--   two servers give it once. winners: each team that took it, with its name as the line said it,
--   so a team taken out goes from the lines under that name. No score is kept anywhere: each is
--   worked out from the days.
--
-- group_goals: what the group saves towards, one a season: a title, its money sign and, when the
--   owner set one, the figure to reach. reached_at: the total has reached it once and the line is
--   written.
-- goal_shares: the one figure a member adds to their group's goal, in whole units of money; never
--   how it was worked out. It goes when they turn it off, leave or delete everything, with the goal,
--   when the next season begins, and 30 days after the season (or after the figure was last sent,
--   when that is later).

-- Up Migration

CREATE TABLE leagues (
  id               uuid PRIMARY KEY,
  name             text NOT NULL
                     CONSTRAINT leagues_name_shape CHECK (
                       char_length(name) BETWEEN 1 AND 40 AND name = btrim(name) AND name !~ '[[:cntrl:]]'
                       AND name !~ U&'[\2028\2029]'
                     ),
  first_monday     date NOT NULL CONSTRAINT leagues_first_monday_is_one CHECK (extract(isodow FROM first_monday) = 1),
  weeks            integer NOT NULL CONSTRAINT leagues_weeks_known CHECK (weeks IN (4, 6, 8)),
  code             text NOT NULL UNIQUE
                     CONSTRAINT leagues_code_shape CHECK (code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$'),
  code_expires_at  timestamptz NOT NULL,
  created_at       timestamptz NOT NULL,
  CONSTRAINT leagues_code_expires_after_made CHECK (code_expires_at > created_at)
);

CREATE TABLE league_teams (
  team_id      uuid PRIMARY KEY,
  seq          bigserial NOT NULL,
  league_id    uuid NOT NULL REFERENCES leagues (id) ON DELETE CASCADE,
  group_id     uuid NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
  joined_as    text NOT NULL,
  joined_at    timestamptz NOT NULL,
  left_at      timestamptz,
  removed      boolean NOT NULL DEFAULT false,
  moved_on_at  timestamptz,
  CONSTRAINT league_teams_own_id CHECK (team_id <> group_id),
  CONSTRAINT league_teams_removed_left CHECK (NOT removed OR left_at IS NOT NULL)
);

CREATE UNIQUE INDEX league_teams_one_current ON league_teams (group_id)
  WHERE left_at IS NULL AND moved_on_at IS NULL;
CREATE INDEX league_teams_by_league ON league_teams (league_id);
CREATE INDEX league_teams_by_group ON league_teams (group_id);

CREATE TABLE league_counts (
  member_id  uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  team_id    uuid NOT NULL REFERENCES league_teams (team_id) ON DELETE CASCADE,
  PRIMARY KEY (member_id, team_id)
);

CREATE INDEX league_counts_by_team ON league_counts (team_id);

CREATE TABLE league_crowns (
  league_id    uuid NOT NULL REFERENCES leagues (id) ON DELETE CASCADE,
  week_monday  date NOT NULL CONSTRAINT league_crowns_week_is_monday CHECK (extract(isodow FROM week_monday) = 1),
  given_at     timestamptz NOT NULL,
  winners      jsonb NOT NULL DEFAULT '{}' CONSTRAINT league_crowns_winners_is_object CHECK (jsonb_typeof(winners) = 'object'),
  PRIMARY KEY (league_id, week_monday)
);

CREATE TABLE group_goals (
  season_id   uuid PRIMARY KEY REFERENCES seasons (id) ON DELETE CASCADE,
  group_id    uuid NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
  title       text NOT NULL
                CONSTRAINT group_goals_title_shape CHECK (
                  char_length(title) BETWEEN 1 AND 40 AND title !~ '[[:cntrl:]]' AND title !~ U&'[\2028\2029]'
                ),
  currency    text NOT NULL CONSTRAINT group_goals_currency_known CHECK (currency IN ('€', '£', '$')),
  target      integer CONSTRAINT group_goals_target_range CHECK (target BETWEEN 1 AND 100000),
  reached_at  timestamptz,
  set_at      timestamptz NOT NULL
);

CREATE INDEX group_goals_by_group ON group_goals (group_id);

CREATE TABLE goal_shares (
  member_id   uuid PRIMARY KEY REFERENCES members (id) ON DELETE CASCADE,
  season_id   uuid NOT NULL REFERENCES group_goals (season_id) ON DELETE CASCADE,
  amount      integer NOT NULL CONSTRAINT goal_shares_amount_range CHECK (amount BETWEEN 0 AND 100000),
  updated_at  timestamptz NOT NULL
);

CREATE INDEX goal_shares_by_season ON goal_shares (season_id);

-- Down Migration

DROP TABLE goal_shares;
DROP TABLE group_goals;
DROP TABLE league_crowns;
DROP TABLE league_counts;
DROP TABLE league_teams;
DROP TABLE leagues;
