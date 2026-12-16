-- Step back, and the weight board's shared percent (PRD-003 US-302, US-303; docs/api.md, "Step back"
-- and "Share as percent").
--
-- members.stepped_back_at: when the member stepped back in that group (null: in the race). While it
--   is set, everyone else reads them as one who shares neither check-ins nor dry days
--   (src/groups/sharing.ts), and the race's pushes do not reach them. Their own switches are kept as
--   they left them. It goes with the membership.
-- weight_shares: one a membership, while the member shares the percent change in their weight since
--   the season's first day. Only what the board needs is kept, in tenths of a percent: `counts` (the
--   figure the board shows), `base` (where the figure stood when the last week with an update before
--   `week` ended; 0 in the first week of sharing) and `week` (the first day, in its season, of the
--   week of the last update). The percent the phone sent is never kept. Kilos never reach the server.
--   A row goes when the member stops sharing, leaves the group or deletes everything, when the
--   group's next season begins, and 30 days after its season ends (src/weight/).

-- Up Migration

ALTER TABLE members ADD COLUMN stepped_back_at timestamptz;

CREATE TABLE weight_shares (
  member_id   uuid PRIMARY KEY REFERENCES members (id) ON DELETE CASCADE,
  season_id   uuid NOT NULL REFERENCES seasons (id) ON DELETE CASCADE,
  week        date NOT NULL,
  counts      smallint NOT NULL CONSTRAINT weight_shares_counts_range CHECK (counts BETWEEN -50 AND 300),
  base        smallint NOT NULL CONSTRAINT weight_shares_base_range CHECK (base BETWEEN -50 AND 300),
  updated_at  timestamptz NOT NULL,
  CONSTRAINT weight_shares_within_a_week CHECK (counts >= base - 10)
);

CREATE INDEX weight_shares_by_season ON weight_shares (season_id);

-- Down Migration

DROP TABLE weight_shares;
ALTER TABLE members DROP COLUMN stepped_back_at;
