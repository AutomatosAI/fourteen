-- "Training now" (PRD-004 US-413) and the weekly counts (US-417).
--
-- members.tell_on_start: "Tell the group when I start a workout", off until the person turns it on.
-- people.friends_training_now: "Friends training now", on as "Friends' check-ins" is.
-- people.training_told_at: when the person's groups were last pushed that they had started, so it is
--   at most once in 3 hours however many groups; emptied by a job once the 3 hours are over.
-- training_now: one row a membership, the start the group's Today shows for 90 minutes. Deleted by a
--   job after 2 hours, with the switch, and with the membership.
--
-- people.counting_off: "Count me in Fourteen's totals" turned off. people.counting_since: when it was
--   last turned back on, so the weeks that ended before then do not count the person; null if never.
-- usage_marks: one row a membership and week (its Monday on the group's clock), four yes-or-no marks
--   and nothing else: no time, no answer, no type, no words. Deleted in the transaction that writes
--   the week's totals, on turning the count off, and with the membership.
-- usage_totals: how many had each mark, by cohort (the Monday of the week a group was started), the
--   group's size band and the week since it was started. No group, person or name. Kept two years.
-- groups.usage_counted_to: the Monday of the group's last week added to the totals, so a week is
--   counted once; null before its first.

-- Up Migration

ALTER TABLE members ADD COLUMN tell_on_start boolean NOT NULL DEFAULT false;
ALTER TABLE people
  ADD COLUMN friends_training_now boolean NOT NULL DEFAULT true,
  ADD COLUMN training_told_at timestamptz,
  ADD COLUMN counting_off boolean NOT NULL DEFAULT false,
  ADD COLUMN counting_since timestamptz;
CREATE INDEX people_training_told ON people (training_told_at) WHERE training_told_at IS NOT NULL;

CREATE TABLE training_now (
  member_id   uuid PRIMARY KEY REFERENCES members (id) ON DELETE CASCADE,
  started_at  timestamptz NOT NULL
);

ALTER TABLE groups
  ADD COLUMN usage_counted_to date CONSTRAINT groups_usage_monday CHECK (extract(isodow FROM usage_counted_to) = 1);

CREATE TABLE usage_marks (
  member_id     uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  week          date NOT NULL CONSTRAINT usage_marks_monday CHECK (extract(isodow FROM week) = 1),
  opened        boolean NOT NULL DEFAULT false,
  checked_in    boolean NOT NULL DEFAULT false,
  answered_dry  boolean NOT NULL DEFAULT false,
  used_coach    boolean NOT NULL DEFAULT false,
  PRIMARY KEY (member_id, week)
);

CREATE TABLE usage_totals (
  cohort        date NOT NULL CONSTRAINT usage_totals_monday CHECK (extract(isodow FROM cohort) = 1),
  size_band     text NOT NULL CONSTRAINT usage_totals_band CHECK (size_band IN ('1', '2-4', '5-9', '10-20')),
  week_number   integer NOT NULL CONSTRAINT usage_totals_week CHECK (week_number >= 1),
  groups        integer NOT NULL CONSTRAINT usage_totals_groups CHECK (groups >= 1),
  members       integer NOT NULL CONSTRAINT usage_totals_members CHECK (members >= groups),
  opened        integer NOT NULL,
  checked_in    integer NOT NULL,
  answered_dry  integer NOT NULL,
  used_coach    integer NOT NULL,
  PRIMARY KEY (cohort, size_band, week_number),
  CONSTRAINT usage_totals_of_members CHECK (
    opened BETWEEN 0 AND members AND checked_in BETWEEN 0 AND members
    AND answered_dry BETWEEN 0 AND members AND used_coach BETWEEN 0 AND members)
);

-- Down Migration

DROP TABLE usage_totals;
DROP TABLE usage_marks;
ALTER TABLE groups DROP COLUMN usage_counted_to;
DROP TABLE training_now;
DROP INDEX people_training_told;
ALTER TABLE people DROP COLUMN counting_since, DROP COLUMN counting_off, DROP COLUMN training_told_at,
  DROP COLUMN friends_training_now;
ALTER TABLE members DROP COLUMN tell_on_start;
