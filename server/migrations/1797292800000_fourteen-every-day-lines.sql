-- Something to do every day (PRD-002 part B): the event lines, pushes and reports it adds.
--
-- chat_events: the new lines. `book` (a member shared a workout or recipe: the item's id, kind and
--   title), `plan` (a member is in for a session on a day: the part of the day and the type),
--   `challenge_set` (the group's challenge for a week: its kind; no member) and `challenge_done`
--   (a member, or the whole group with no member, did the week's challenge). `season` is listed
--   too, for PRD-002 part A's season lines, so whichever of the two changes runs last keeps both.
--   A line with no member is a week's line, a season's line or a tombstone.
-- pushes: the kinds `challenge_set`, `cheer` and `plan`.
-- push_days: the claim for the first `plan` push of a day in a group.
-- reports: a report of an item in the group's book (`book`).

-- Up Migration

ALTER TABLE chat_events DROP CONSTRAINT chat_events_type_known;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_type_known
  CHECK (type IN ('check_in', 'pint', 'joined', 'left', 'crown', 'round_up', 'season',
                  'book', 'plan', 'challenge_set', 'challenge_done'));
ALTER TABLE chat_events DROP CONSTRAINT chat_events_member_line;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_member_line
  CHECK (type IN ('crown', 'round_up', 'season', 'challenge_set', 'challenge_done') OR member_id IS NOT NULL
         OR removed_at IS NOT NULL);
ALTER TABLE chat_events ADD CONSTRAINT chat_events_challenge_week
  CHECK (type NOT IN ('challenge_set', 'challenge_done') OR week_monday IS NOT NULL OR removed_at IS NOT NULL);
ALTER TABLE chat_events ADD CONSTRAINT chat_events_plan_day
  CHECK (type <> 'plan' OR day IS NOT NULL OR removed_at IS NOT NULL);

ALTER TABLE pushes DROP CONSTRAINT pushes_kind_known;
ALTER TABLE pushes ADD CONSTRAINT pushes_kind_known
  CHECK (kind IN ('mention', 'message', 'check_in', 'pint', 'round_up', 'trained_today', 'challenge_set', 'cheer', 'plan'));

ALTER TABLE push_days DROP CONSTRAINT push_days_kind_known;
ALTER TABLE push_days ADD CONSTRAINT push_days_kind_known CHECK (kind IN ('trained_today', 'plan'));

ALTER TABLE reports DROP CONSTRAINT reports_target_known;
ALTER TABLE reports ADD CONSTRAINT reports_target_known CHECK (target IN ('message', 'event', 'private_reply', 'book'));

-- Down Migration

DELETE FROM reports WHERE target = 'book';
ALTER TABLE reports DROP CONSTRAINT reports_target_known;
ALTER TABLE reports ADD CONSTRAINT reports_target_known CHECK (target IN ('message', 'event', 'private_reply'));
DELETE FROM push_days WHERE kind = 'plan';
ALTER TABLE push_days DROP CONSTRAINT push_days_kind_known;
ALTER TABLE push_days ADD CONSTRAINT push_days_kind_known CHECK (kind IN ('trained_today'));
DELETE FROM pushes WHERE kind IN ('challenge_set', 'cheer', 'plan');
ALTER TABLE pushes DROP CONSTRAINT pushes_kind_known;
ALTER TABLE pushes ADD CONSTRAINT pushes_kind_known
  CHECK (kind IN ('mention', 'message', 'check_in', 'pint', 'round_up', 'trained_today'));
DELETE FROM chat_events WHERE type IN ('book', 'plan', 'challenge_set', 'challenge_done');
ALTER TABLE chat_events DROP CONSTRAINT chat_events_plan_day;
ALTER TABLE chat_events DROP CONSTRAINT chat_events_challenge_week;
ALTER TABLE chat_events DROP CONSTRAINT chat_events_member_line;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_member_line
  CHECK (type IN ('crown', 'round_up', 'season') OR member_id IS NOT NULL OR removed_at IS NOT NULL);
ALTER TABLE chat_events DROP CONSTRAINT chat_events_type_known;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_type_known
  CHECK (type IN ('check_in', 'pint', 'joined', 'left', 'crown', 'round_up', 'season'));
