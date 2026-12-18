-- The week ahead (PRD-004 US-401 and US-403): a person's week plan, and a big night told to a group.
--
-- week_plans: a day of a member's week plan that is not a plan yet: the day, the part of the day and
--   the kind of session (null: not said). One a member a day. A day that is today or tomorrow on the
--   group's clock is kept as its `plan` line instead (chat_events), never as a row here too. The jobs
--   turn each row into that line at noon the day before, and delete the rows of days gone by.
-- big_nights: a night a member told this group about: its date, its kind (a fixed list), its
--   `big_night` line, when it was told (a night told from 16:00 on its own day is not pushed) and when
--   the 16:00 push was claimed. One a member a day here; one a person a day, whichever group, in
--   big-nights/store.ts. It goes two days after its date, its line with it. A night kept to oneself
--   never reaches the server.
--
-- Both hang off the membership: they go when it ends and with delete all (ON DELETE CASCADE).

-- Up Migration

CREATE TABLE week_plans (
  member_id  uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  day        date NOT NULL,
  part       text NOT NULL CONSTRAINT week_plans_part_known CHECK (part IN ('morning', 'midday', 'evening')),
  type       text CONSTRAINT week_plans_type_known CHECK (
               type IN ('run', 'walk', 'cycle', 'swim', 'strength', 'hiit', 'yoga', 'sport', 'other')
             ),
  PRIMARY KEY (member_id, day)
);

CREATE INDEX week_plans_by_day ON week_plans (day);

CREATE TABLE big_nights (
  member_id  uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  day        date NOT NULL,
  kind       text NOT NULL
               CONSTRAINT big_nights_kind_known CHECK (
                 kind IN ('night_out', 'work_do', 'wedding', 'stag_or_hen', 'match', 'birthday', 'other')
               ),
  line_id    uuid NOT NULL UNIQUE REFERENCES chat_events (id) ON DELETE CASCADE,
  told_at    timestamptz NOT NULL,
  pushed_at  timestamptz,
  PRIMARY KEY (member_id, day)
);

CREATE INDEX big_nights_by_day ON big_nights (day);
CREATE INDEX chat_events_big_nights_by_day ON chat_events (group_id, day) WHERE type = 'big_night';

-- Down Migration

DROP INDEX chat_events_big_nights_by_day;
DROP TABLE big_nights;
DROP TABLE week_plans;
