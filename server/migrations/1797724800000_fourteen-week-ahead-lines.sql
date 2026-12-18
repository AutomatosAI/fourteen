-- The week ahead (PRD-004): the event lines, pushes, reports and drafts its parts add, in one place, so
-- each part's own migration adds only its tables.
--
-- chat_events: `week_planned` (a member has planned their week; week_monday is the week's Monday, one a
--   member a week) and `big_night` (a member told the group about a hard night; day is its date), both a
--   member's; `league` (a team joined the group's league), `league_crown` (a league week's winners;
--   week_monday), `goal_set` and `goal_reached` (the group's goal), with no member.
-- chat_line_shown: a week planned is about a member's training, as a plan is, so it tells nobody while
--   the member does not share check-ins. A big night told is the member's choice each time, as a pint is.
-- pushes: `big_night`, `league_crown` and `training_now`.
-- reports: a report of a team in the group's league (`team`).
-- draft_receipts: Chef's dinners for a week and Trainer's programmes.

-- Up Migration

ALTER TABLE chat_events DROP CONSTRAINT chat_events_type_known;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_type_known
  CHECK (type IN ('check_in', 'pint', 'joined', 'left', 'crown', 'round_up', 'season',
                  'book', 'plan', 'challenge_set', 'challenge_done', 'photo',
                  'week_planned', 'big_night', 'league', 'league_crown', 'goal_set', 'goal_reached'));
ALTER TABLE chat_events DROP CONSTRAINT chat_events_member_line;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_member_line
  CHECK (type IN ('crown', 'round_up', 'season', 'challenge_set', 'challenge_done',
                  'league', 'league_crown', 'goal_set', 'goal_reached')
         OR member_id IS NOT NULL OR removed_at IS NOT NULL);
ALTER TABLE chat_events ADD CONSTRAINT chat_events_ahead_week
  CHECK (type NOT IN ('week_planned', 'league_crown') OR week_monday IS NOT NULL OR removed_at IS NOT NULL);
ALTER TABLE chat_events ADD CONSTRAINT chat_events_big_night_day
  CHECK (type <> 'big_night' OR day IS NOT NULL OR removed_at IS NOT NULL);
CREATE UNIQUE INDEX chat_events_one_week_planned ON chat_events (member_id, week_monday)
  WHERE type = 'week_planned' AND removed_at IS NULL;
CREATE UNIQUE INDEX chat_events_one_league_crown ON chat_events (group_id, week_monday)
  WHERE type = 'league_crown' AND removed_at IS NULL;

CREATE OR REPLACE FUNCTION chat_line_shown(line_type text, line_member uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT line_member IS NULL OR line_type NOT IN ('check_in', 'plan', 'challenge_done', 'week_planned')
      OR EXISTS (SELECT 1 FROM members m WHERE m.id = line_member AND m.shares_check_ins AND m.stepped_back_at IS NULL);
$$;

ALTER TABLE pushes DROP CONSTRAINT pushes_kind_known;
ALTER TABLE pushes ADD CONSTRAINT pushes_kind_known
  CHECK (kind IN ('mention', 'message', 'check_in', 'pint', 'round_up', 'trained_today', 'challenge_set', 'cheer', 'plan',
                  'big_night', 'league_crown', 'training_now'));

ALTER TABLE reports DROP CONSTRAINT reports_target_known;
ALTER TABLE reports ADD CONSTRAINT reports_target_known
  CHECK (target IN ('message', 'event', 'private_reply', 'book', 'team'));

ALTER TABLE draft_receipts DROP CONSTRAINT draft_receipts_kind_known;
ALTER TABLE draft_receipts ADD CONSTRAINT draft_receipts_kind_known
  CHECK (kind IN ('workout', 'recipe', 'dinners', 'programme'));

-- Down Migration

DELETE FROM draft_receipts WHERE kind IN ('dinners', 'programme');
ALTER TABLE draft_receipts DROP CONSTRAINT draft_receipts_kind_known;
ALTER TABLE draft_receipts ADD CONSTRAINT draft_receipts_kind_known CHECK (kind IN ('workout', 'recipe'));
DELETE FROM reports WHERE target = 'team';
ALTER TABLE reports DROP CONSTRAINT reports_target_known;
ALTER TABLE reports ADD CONSTRAINT reports_target_known CHECK (target IN ('message', 'event', 'private_reply', 'book'));
DELETE FROM pushes WHERE kind IN ('big_night', 'league_crown', 'training_now');
ALTER TABLE pushes DROP CONSTRAINT pushes_kind_known;
ALTER TABLE pushes ADD CONSTRAINT pushes_kind_known
  CHECK (kind IN ('mention', 'message', 'check_in', 'pint', 'round_up', 'trained_today', 'challenge_set', 'cheer', 'plan'));
DELETE FROM chat_events WHERE type IN ('week_planned', 'big_night', 'league', 'league_crown', 'goal_set', 'goal_reached');
CREATE OR REPLACE FUNCTION chat_line_shown(line_type text, line_member uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT line_member IS NULL OR line_type NOT IN ('check_in', 'plan', 'challenge_done')
      OR EXISTS (SELECT 1 FROM members m WHERE m.id = line_member AND m.shares_check_ins AND m.stepped_back_at IS NULL);
$$;
DROP INDEX chat_events_one_league_crown;
DROP INDEX chat_events_one_week_planned;
ALTER TABLE chat_events DROP CONSTRAINT chat_events_big_night_day;
ALTER TABLE chat_events DROP CONSTRAINT chat_events_ahead_week;
ALTER TABLE chat_events DROP CONSTRAINT chat_events_member_line;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_member_line
  CHECK (type IN ('crown', 'round_up', 'season', 'challenge_set', 'challenge_done') OR member_id IS NOT NULL
         OR removed_at IS NOT NULL);
ALTER TABLE chat_events DROP CONSTRAINT chat_events_type_known;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_type_known
  CHECK (type IN ('check_in', 'pint', 'joined', 'left', 'crown', 'round_up', 'season',
                  'book', 'plan', 'challenge_set', 'challenge_done', 'photo'));
