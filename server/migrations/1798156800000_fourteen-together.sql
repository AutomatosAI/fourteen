-- Training together (PRD-009 US-903; docs/api.md, "Train together"): the tables, and the event line, the
-- push and the report it adds.
--
-- together_rooms: a workout a group does together. `content` is the workout as the server read it when the
--   room was opened, with who wrote it (null: a person) and the check-in its finish offers first (a
--   library workout's). `opened_by` is who opened it, null once their membership's row has gone; the room
--   carries on. `library`: the workout is one of the library's. When it is not, `words_by` is whose it is
--   (the opener's own, or whoever shared it to the group's book), null once their membership's row has gone:
--   whoever is apart from them by a block sees nothing of it. `state`: waiting (starts_at null), going, over (ended_at set). One that nobody started is
--   over with starts_at null. The jobs delete a room a day after ended_at.
-- together_people: a member in a room: how far they are (`step` moves of the workout's own count, rounds
--   counted), and the times their minutes are worked out from. Never a weight, a heart rate or a move
--   skipped. A row goes with the membership and with the room.
-- chat_events: `together`, a room's end with two or more finished; no member (its data holds memberIds).
-- pushes: `together`, in place of training_now. reports: `together`, a room's workout.

-- Up Migration

CREATE TABLE together_rooms (
  id          uuid PRIMARY KEY,
  group_id    uuid NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
  opened_by   uuid REFERENCES members (id) ON DELETE SET NULL,
  content     jsonb NOT NULL CONSTRAINT together_rooms_content_size CHECK (octet_length(content::text) <= 16384),
  library     boolean NOT NULL,
  words_by    uuid REFERENCES members (id) ON DELETE SET NULL,
  written_by  text CONSTRAINT together_rooms_written_by_known CHECK (written_by IN ('trainer', 'chef', 'app')),
  check_in    text CONSTRAINT together_rooms_check_in_known
              CHECK (check_in IN ('run', 'walk', 'cycle', 'swim', 'strength', 'hiit', 'yoga', 'sport', 'other')),
  state       text NOT NULL DEFAULT 'waiting' CONSTRAINT together_rooms_state_known CHECK (state IN ('waiting', 'going', 'over')),
  opened_at   timestamptz NOT NULL,
  starts_at   timestamptz,
  ended_at    timestamptz,
  CONSTRAINT together_rooms_words CHECK (NOT library OR words_by IS NULL),
  CONSTRAINT together_rooms_started CHECK (CASE state WHEN 'waiting' THEN starts_at IS NULL WHEN 'going' THEN starts_at IS NOT NULL ELSE true END),
  CONSTRAINT together_rooms_ended CHECK ((state = 'over') = (ended_at IS NOT NULL))
);

CREATE INDEX together_rooms_by_group ON together_rooms (group_id, opened_at DESC);
CREATE INDEX together_rooms_open ON together_rooms (opened_at) WHERE state <> 'over';
CREATE INDEX together_rooms_ended_at ON together_rooms (ended_at) WHERE state = 'over';
CREATE INDEX together_rooms_opened_by ON together_rooms (opened_by);
CREATE INDEX together_rooms_words_by ON together_rooms (words_by);

CREATE TABLE together_people (
  room_id      uuid NOT NULL REFERENCES together_rooms (id) ON DELETE CASCADE,
  member_id    uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  state        text NOT NULL DEFAULT 'in' CONSTRAINT together_people_state_known CHECK (state IN ('in', 'going', 'paused', 'done', 'stopped')),
  step         integer NOT NULL DEFAULT 0 CONSTRAINT together_people_step CHECK (step BETWEEN 0 AND 360),
  joined_at    timestamptz NOT NULL,
  began_at     timestamptz,
  paused_at    timestamptz,
  paused_ms    bigint NOT NULL DEFAULT 0 CONSTRAINT together_people_paused CHECK (paused_ms >= 0),
  finished_at  timestamptz,
  PRIMARY KEY (room_id, member_id),
  CONSTRAINT together_people_paused_at CHECK ((state = 'paused') = (paused_at IS NOT NULL)),
  CONSTRAINT together_people_finished CHECK ((state IN ('done', 'stopped')) = (finished_at IS NOT NULL))
);

CREATE INDEX together_people_by_member ON together_people (member_id);

ALTER TABLE chat_events DROP CONSTRAINT chat_events_type_known;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_type_known
  CHECK (type IN ('check_in', 'pint', 'joined', 'left', 'crown', 'round_up', 'season',
                  'book', 'plan', 'challenge_set', 'challenge_done', 'photo',
                  'week_planned', 'big_night', 'league', 'league_crown', 'goal_set', 'goal_reached', 'together'));
ALTER TABLE chat_events DROP CONSTRAINT chat_events_member_line;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_member_line
  CHECK (type IN ('crown', 'round_up', 'season', 'challenge_set', 'challenge_done',
                  'league', 'league_crown', 'goal_set', 'goal_reached', 'together')
         OR member_id IS NOT NULL OR removed_at IS NOT NULL);

ALTER TABLE pushes DROP CONSTRAINT pushes_kind_known;
ALTER TABLE pushes ADD CONSTRAINT pushes_kind_known
  CHECK (kind IN ('mention', 'message', 'check_in', 'pint', 'round_up', 'trained_today', 'challenge_set', 'cheer', 'plan',
                  'big_night', 'league_crown', 'training_now', 'together'));

ALTER TABLE reports DROP CONSTRAINT reports_target_known;
ALTER TABLE reports ADD CONSTRAINT reports_target_known
  CHECK (target IN ('message', 'event', 'private_reply', 'book', 'team', 'library', 'together'));

-- Down Migration

DELETE FROM reports WHERE target = 'together';
ALTER TABLE reports DROP CONSTRAINT reports_target_known;
ALTER TABLE reports ADD CONSTRAINT reports_target_known
  CHECK (target IN ('message', 'event', 'private_reply', 'book', 'team', 'library'));
DELETE FROM pushes WHERE kind = 'together';
ALTER TABLE pushes DROP CONSTRAINT pushes_kind_known;
ALTER TABLE pushes ADD CONSTRAINT pushes_kind_known
  CHECK (kind IN ('mention', 'message', 'check_in', 'pint', 'round_up', 'trained_today', 'challenge_set', 'cheer', 'plan',
                  'big_night', 'league_crown', 'training_now'));
DELETE FROM chat_events WHERE type = 'together';
ALTER TABLE chat_events DROP CONSTRAINT chat_events_member_line;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_member_line
  CHECK (type IN ('crown', 'round_up', 'season', 'challenge_set', 'challenge_done',
                  'league', 'league_crown', 'goal_set', 'goal_reached')
         OR member_id IS NOT NULL OR removed_at IS NOT NULL);
ALTER TABLE chat_events DROP CONSTRAINT chat_events_type_known;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_type_known
  CHECK (type IN ('check_in', 'pint', 'joined', 'left', 'crown', 'round_up', 'season',
                  'book', 'plan', 'challenge_set', 'challenge_done', 'photo',
                  'week_planned', 'big_night', 'league', 'league_crown', 'goal_set', 'goal_reached'));
DROP TABLE together_people;
DROP TABLE together_rooms;
