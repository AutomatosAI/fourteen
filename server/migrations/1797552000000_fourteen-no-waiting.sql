-- No group waits for a date (docs/api.md, "A season that starts any day").
--
-- A group whose season was set for a later day ran nothing until that day: no boards, no dry
-- question, no challenge. From this version the server runs a warm-up until that day
-- (src/groups/warm-up.ts).
--
-- seasons: warm_up marks the server's own warm-up, which gives way when the owner moves the season
--   to come. seasons_length lets a season be one day long (a group made on a Sunday for the
--   Monday); the API still takes none under two days.
--
-- The groups still waiting for the season they were started with (its added_at is null) are put right
-- here, once, each on its own clock: that season starts today. A season the owner added after it is
-- theirs to keep where they put it, and is never touched.
--
-- - No season running: the one to come starts today and ends when it was to end, at most 92 days on.
-- - A season is running before it, which can only be a warm-up the owner started: the two become one.
--   The one to come goes first (no two seasons of a group share a day), and the running one takes
--   its last day (at most 92 days), its targets and its forfeit. Nothing checked in or answered so
--   far is lost: those rows are the membership's, not the season's.
--
-- Down takes the one-day warm-ups out (a one-day season is refused again) and the mark off; the
-- dates a group waited for are not kept, so none come back.

-- Up Migration

ALTER TABLE seasons ADD COLUMN warm_up boolean NOT NULL DEFAULT false;
ALTER TABLE seasons DROP CONSTRAINT seasons_length;
ALTER TABLE seasons ADD CONSTRAINT seasons_length CHECK (ends_on - starts_on BETWEEN 0 AND 91);

DO $$
DECLARE
  waiting record;
  running record;
BEGIN
  FOR waiting IN
    SELECT s.*, clock.today
      FROM groups g
      CROSS JOIN LATERAL (SELECT (now() AT TIME ZONE g.time_zone)::date AS today) clock
      JOIN seasons s ON s.group_id = g.id AND s.added_at IS NULL AND s.starts_on > clock.today
  LOOP
    SELECT * INTO running FROM seasons
     WHERE group_id = waiting.group_id AND waiting.today BETWEEN starts_on AND ends_on;
    IF FOUND THEN
      DELETE FROM seasons WHERE id = waiting.id;
      UPDATE seasons
         SET ends_on = LEAST(waiting.ends_on, running.starts_on + 91),
             sessions_target = waiting.sessions_target,
             dry_days_target = waiting.dry_days_target,
             forfeit = waiting.forfeit
       WHERE id = running.id;
    ELSE
      UPDATE seasons SET starts_on = waiting.today, ends_on = LEAST(ends_on, waiting.today + 91) WHERE id = waiting.id;
    END IF;
  END LOOP;
END
$$;

-- Down Migration

DELETE FROM seasons WHERE ends_on = starts_on;
ALTER TABLE seasons DROP CONSTRAINT seasons_length;
ALTER TABLE seasons ADD CONSTRAINT seasons_length CHECK (ends_on - starts_on BETWEEN 1 AND 91);
ALTER TABLE seasons DROP COLUMN warm_up;
