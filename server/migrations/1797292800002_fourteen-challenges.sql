-- The week's challenge (PRD-002 US-206).
--
-- challenges: one a group a week, keyed in `week_monday` by the week's first day in its season (the
--   Monday, or the season's first day for a short first week), as the season's crown and round-up
--   lines are (migrations/1797206400006_fourteen-seasons.sql): its kind, whether the owner has swapped it
--   (once a week), and when it was set. The row is the claim: the first server to write it sets
--   the week's challenge, however many run. Who has done it is worked out from check-ins each time
--   it is read; nothing about a person is kept here. It goes with the group.
-- chat_events: one `challenge_set` line a group a week, and one `challenge_done` line a member (or
--   the group, with no member) a week.

-- Up Migration

CREATE TABLE challenges (
  group_id     uuid NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
  week_monday  date NOT NULL,
  kind         text NOT NULL
                 CONSTRAINT challenges_kind_known CHECK (kind IN ('early_bird', 'lunch_break', 'weekend_double', 'mix_it_up',
                                                                  'long_one', 'four_days', 'back_to_back', 'out_the_door',
                                                                  'everyone_trains')),
  swapped      boolean NOT NULL DEFAULT false,
  set_at       timestamptz NOT NULL,
  PRIMARY KEY (group_id, week_monday)
);

CREATE UNIQUE INDEX chat_events_one_challenge_set ON chat_events (group_id, week_monday) WHERE type = 'challenge_set';
CREATE UNIQUE INDEX chat_events_one_challenge_done
  ON chat_events (group_id, week_monday, (coalesce(member_id::text, ''))) WHERE type = 'challenge_done';

-- Down Migration

DROP INDEX chat_events_one_challenge_done;
DROP INDEX chat_events_one_challenge_set;
DROP TABLE challenges;
