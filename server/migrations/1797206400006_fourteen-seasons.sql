-- A season that starts any day (PRD-002 US-201): a group may hold more than one season, never two
-- on one day.
--
-- seasons: no longer one a group (the unique key on group_id goes). added_at is when the owner added
--   the season to a group that already had one (POST /v1/groups/current/seasons); null for the
--   season the group was started with, so every season there is today keeps null and gets no
--   `season` line. added_by is the owner who added it (null for the first, and once that person
--   has deleted their data): a retried add of the same dates by the same owner is the same season.
-- seasons_apart: two seasons of one group never share a day. The trigger takes the group's row
--   lock (as members_cap does) before it looks, so two owners' taps racing are refused by the
--   database whatever the code above does: the second waits for the first, then sees its row.
-- season_on(group, day): THE current season of a group on a day of its own clock (the caller
--   works the day out in the group's zone): the one holding the day; if none does, the earliest
--   still to come; if none is to come, the last that ended. Every query that means "the season"
--   reads it through this one function.
-- chat_events: a `season` line, written once a season (the unique index is the claim), keyed by
--   its first day in `day`. It names no member.
-- crown and round_up lines and round_up_asks keep their key in `week_monday`, which from now on
--   holds the first day of the season's week: the Monday, or the season's first day for a short
--   first week. Two seasons can share a calendar week (one ends on a Wednesday, the next starts on
--   the Thursday), never a first day. Before this file no group had a season under way, so no row
--   holds a first week's Monday that this changes.

-- Up Migration

ALTER TABLE seasons DROP CONSTRAINT seasons_group_id_key;
ALTER TABLE seasons ADD COLUMN added_at timestamptz;
ALTER TABLE seasons ADD COLUMN added_by text REFERENCES people (id) ON DELETE SET NULL;
CREATE INDEX seasons_by_group ON seasons (group_id, starts_on);

CREATE FUNCTION seasons_apart() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM groups WHERE id = NEW.group_id FOR UPDATE;
  IF EXISTS (SELECT 1 FROM seasons
              WHERE group_id = NEW.group_id AND id <> NEW.id
                AND starts_on <= NEW.ends_on AND ends_on >= NEW.starts_on) THEN
    RAISE EXCEPTION 'a group''s seasons never share a day'
      USING ERRCODE = 'exclusion_violation', CONSTRAINT = 'seasons_apart', TABLE = 'seasons';
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER seasons_apart BEFORE INSERT OR UPDATE OF group_id, starts_on, ends_on ON seasons
  FOR EACH ROW EXECUTE FUNCTION seasons_apart();

CREATE FUNCTION season_on(in_group uuid, on_day date) RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT s.id FROM seasons s
   WHERE s.group_id = in_group
   ORDER BY CASE WHEN on_day BETWEEN s.starts_on AND s.ends_on THEN 0
                 WHEN s.starts_on > on_day THEN 1
                 ELSE 2 END,
            CASE WHEN s.starts_on > on_day THEN s.starts_on END ASC NULLS LAST,
            s.ends_on DESC
   LIMIT 1
$$;

ALTER TABLE chat_events DROP CONSTRAINT chat_events_type_known;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_type_known
  CHECK (type IN ('check_in', 'pint', 'joined', 'left', 'crown', 'round_up', 'season'));
ALTER TABLE chat_events DROP CONSTRAINT chat_events_member_line;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_member_line
  CHECK (type IN ('crown', 'round_up', 'season') OR member_id IS NOT NULL OR removed_at IS NOT NULL);
ALTER TABLE chat_events ADD CONSTRAINT chat_events_season_day CHECK (type <> 'season' OR day IS NOT NULL);
CREATE UNIQUE INDEX chat_events_one_a_season ON chat_events (group_id, day) WHERE type = 'season';

-- Down Migration

DROP INDEX chat_events_one_a_season;
DELETE FROM chat_events WHERE type = 'season';
ALTER TABLE chat_events DROP CONSTRAINT chat_events_season_day;
ALTER TABLE chat_events DROP CONSTRAINT chat_events_member_line;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_member_line
  CHECK (type IN ('crown', 'round_up') OR member_id IS NOT NULL OR removed_at IS NOT NULL);
ALTER TABLE chat_events DROP CONSTRAINT chat_events_type_known;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_type_known
  CHECK (type IN ('check_in', 'pint', 'joined', 'left', 'crown', 'round_up'));
DROP FUNCTION season_on(uuid, date);
DROP TRIGGER seasons_apart ON seasons;
DROP FUNCTION seasons_apart();
DROP INDEX seasons_by_group;
DELETE FROM seasons WHERE added_at IS NOT NULL;
ALTER TABLE seasons DROP COLUMN added_by;
ALTER TABLE seasons DROP COLUMN added_at;
ALTER TABLE seasons ADD CONSTRAINT seasons_group_id_key UNIQUE (group_id);
