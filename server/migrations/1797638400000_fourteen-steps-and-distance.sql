-- Steps and distance shared with a group, by the person's choice (docs/api.md, "Steps and distance
-- shared"), and nothing else about their health.
--
-- activity_shares: one row a membership and kind ('steps' or 'distance') while the member shares it
--   with that group: the switch, and when it was turned on. It goes when the member turns it off,
--   leaves the group or deletes everything (src/groups/leaving.ts, with the membership's rows).
-- activity_weeks: the week's total the phone sent for a share, one a share, season and week: `week`
--   is the week's first day in its season (the key the crown uses), `total` the week's steps, or the
--   metres of the week's sessions. Never a single reading, never a day, never sleep, heart rate or
--   weight. It goes with its share (the foreign key), with the season, when the group's next season
--   begins and 30 days after its season ends (src/activity/store.ts, a job).

-- Up Migration

CREATE TABLE activity_shares (
  member_id   uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  kind        text NOT NULL CONSTRAINT activity_shares_kind CHECK (kind IN ('steps', 'distance')),
  started_at  timestamptz NOT NULL,
  PRIMARY KEY (member_id, kind)
);

CREATE TABLE activity_weeks (
  member_id   uuid NOT NULL,
  kind        text NOT NULL,
  season_id   uuid NOT NULL REFERENCES seasons (id) ON DELETE CASCADE,
  week        date NOT NULL,
  total       integer NOT NULL CONSTRAINT activity_weeks_total_range CHECK (total BETWEEN 0 AND 2000000),
  updated_at  timestamptz NOT NULL,
  PRIMARY KEY (member_id, kind, season_id, week),
  FOREIGN KEY (member_id, kind) REFERENCES activity_shares (member_id, kind) ON DELETE CASCADE
);

CREATE INDEX activity_weeks_by_season ON activity_weeks (season_id, week);

-- Down Migration

DROP TABLE activity_weeks;
DROP TABLE activity_shares;
