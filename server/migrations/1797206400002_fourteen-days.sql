-- The season's days: each member's targets, their dry-day answers and their check-ins.
--
-- Every row hangs off the membership (members.id), never the person: a person's days belong to
-- their time in one group. Deleting a membership row deletes its days with it (ON DELETE CASCADE).
-- Leaving a group (left_at) deletes nothing; what leaving and erasing do is decided later.
--
-- member_targets: a member's sessions a week (1 to 7) and whether they are doing dry days, kept
-- with the Monday (in the group's zone) of the week the change was made in. A week is scored by the
-- latest change made in or before it, so a change counts from its own week and a week already
-- final keeps its score. One row a member a week: a second change in a week replaces the first.
-- dry_days: one answer a member a day, "dry" or "drink", and when it was given.
-- check_ins: one a member a day: when it started, its minutes (20 to 600), its type, and where it
-- came from ("health", read from the phone's health store, or "manual", typed). Nothing else: no
-- place, no route, no heart rate, no other sample.

-- Up Migration

CREATE TABLE member_targets (
  member_id        uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  from_monday      date NOT NULL CONSTRAINT member_targets_from_a_monday CHECK (extract(isodow FROM from_monday) = 1),
  sessions_a_week  integer NOT NULL CONSTRAINT member_targets_sessions_range CHECK (sessions_a_week BETWEEN 1 AND 7),
  dry              boolean NOT NULL,
  set_at           timestamptz NOT NULL,
  PRIMARY KEY (member_id, from_monday)
);

CREATE TABLE dry_days (
  member_id    uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  day          date NOT NULL,
  answer       text NOT NULL CONSTRAINT dry_days_answer_known CHECK (answer IN ('dry', 'drink')),
  answered_at  timestamptz NOT NULL,
  PRIMARY KEY (member_id, day)
);

CREATE TABLE check_ins (
  member_id    uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  day          date NOT NULL,
  started_at   timestamptz NOT NULL,
  minutes      integer NOT NULL CONSTRAINT check_ins_minutes_range CHECK (minutes BETWEEN 20 AND 600),
  type         text NOT NULL
                 CONSTRAINT check_ins_type_known CHECK (
                   type IN ('run', 'walk', 'cycle', 'swim', 'strength', 'hiit', 'yoga', 'sport', 'other')
                 ),
  source       text NOT NULL CONSTRAINT check_ins_source_known CHECK (source IN ('health', 'manual')),
  recorded_at  timestamptz NOT NULL,
  PRIMARY KEY (member_id, day)
);

-- Down Migration

DROP TABLE check_ins;
DROP TABLE dry_days;
DROP TABLE member_targets;
