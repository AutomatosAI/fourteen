-- The coaches, the group's room, the timeline's event lines, the pint button and the round-up.
--
-- groups.banter: how hard Auto teases the group (gentle, banter or merciless).
-- coach_threads: which Automatos conversation carries a person's private thread with each coach.
--   No word of the thread is kept here.
-- turn_leases: one turn at a time for a person ('turn'), and one forget-all ('forget'): a row is
--   held until it is released or its time runs out, so a crashed request frees it on its own.
-- coach_turns: when each of a person's turns started, for the turns-a-day limit. No words.
-- group_rooms: a group's room in Automatos (made on first need), what the server last put in it
--   (synced: each member's display name as sent, and the agents), and changed_seq, a counter moved
--   on every write the server makes into the room, so a poll knows when to read Automatos again.
--   watch_until: until when a poll reads Automatos anyway (a coach still answering after the
--   server stopped waiting). claimed_at: a room being made, so two requests never make two.
-- chat_events: the server's own event lines. seq orders them for polls; a changed line takes a new
--   seq, and a line taken back is kept as removed (removed_at) so a poll can say it went. data holds
--   what the line shows; never a weight, a place, a route or a heart rate.
-- pint_presses: every press of the pint button, with the day it fell on in the group's zone.
-- round_up_asks: the ask to Auto for a week's round-up words, tried at most twice.

-- Up Migration

ALTER TABLE groups
  ADD COLUMN banter text NOT NULL DEFAULT 'banter'
    CONSTRAINT groups_banter_known CHECK (banter IN ('gentle', 'banter', 'merciless'));

CREATE TABLE coach_threads (
  person_id   text NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  coach       text NOT NULL CONSTRAINT coach_threads_coach_known CHECK (coach IN ('auto', 'trainer', 'chef')),
  chat_id     text NOT NULL CONSTRAINT coach_threads_chat_id_shape CHECK (chat_id ~ '^[A-Za-z0-9-]{1,128}$'),
  updated_at  timestamptz NOT NULL,
  PRIMARY KEY (person_id, coach)
);

CREATE TABLE turn_leases (
  person_id   text NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  kind        text NOT NULL CONSTRAINT turn_leases_kind_known CHECK (kind IN ('turn', 'forget')),
  token       uuid NOT NULL,
  expires_at  timestamptz NOT NULL,
  PRIMARY KEY (person_id, kind)
);

CREATE TABLE coach_turns (
  person_id   text NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  started_at  timestamptz NOT NULL
);

CREATE INDEX coach_turns_by_person ON coach_turns (person_id, started_at);

CREATE TABLE group_rooms (
  group_id     uuid PRIMARY KEY REFERENCES groups (id) ON DELETE CASCADE,
  room_id      text CONSTRAINT group_rooms_room_id_shape CHECK (room_id ~ '^[A-Za-z0-9-]{1,128}$'),
  synced       jsonb NOT NULL DEFAULT '{"members": {}, "agents": []}'::jsonb,
  changed_seq  bigint NOT NULL DEFAULT 0,
  watch_until  timestamptz,
  claimed_at   timestamptz NOT NULL
);

CREATE TABLE chat_events (
  id           uuid PRIMARY KEY,
  seq          bigserial NOT NULL UNIQUE,
  group_id     uuid NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
  member_id    uuid REFERENCES members (id) ON DELETE CASCADE,
  type         text NOT NULL
                 CONSTRAINT chat_events_type_known CHECK (type IN ('check_in', 'pint', 'joined', 'crown', 'round_up')),
  day          date,
  week_monday  date,
  data         jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at   timestamptz NOT NULL,
  removed_at   timestamptz,
  CONSTRAINT chat_events_member_line CHECK (type IN ('crown', 'round_up') OR member_id IS NOT NULL),
  CONSTRAINT chat_events_week_line CHECK (type NOT IN ('crown', 'round_up') OR week_monday IS NOT NULL),
  CONSTRAINT chat_events_check_in_day CHECK (type <> 'check_in' OR day IS NOT NULL)
);

CREATE INDEX chat_events_by_group ON chat_events (group_id, created_at, id);
CREATE INDEX chat_events_by_group_seq ON chat_events (group_id, seq);
CREATE UNIQUE INDEX chat_events_one_check_in ON chat_events (member_id, day) WHERE type = 'check_in';
CREATE UNIQUE INDEX chat_events_one_a_week ON chat_events (group_id, type, week_monday) WHERE type IN ('crown', 'round_up');

CREATE TABLE pint_presses (
  id               uuid PRIMARY KEY,
  member_id        uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  pressed_at       timestamptz NOT NULL,
  day              date NOT NULL,
  tell             text NOT NULL CONSTRAINT pint_presses_tell_known CHECK (tell IN ('auto', 'group')),
  acknowledged_at  timestamptz
);

CREATE INDEX pint_presses_by_member ON pint_presses (member_id, pressed_at);

CREATE TABLE round_up_asks (
  group_id     uuid NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
  week_monday  date NOT NULL,
  attempts     integer NOT NULL DEFAULT 0 CONSTRAINT round_up_asks_attempts_range CHECK (attempts BETWEEN 0 AND 2),
  next_try_at  timestamptz NOT NULL,
  message_id   text,
  done_at      timestamptz,
  PRIMARY KEY (group_id, week_monday)
);

-- Down Migration

DROP TABLE round_up_asks;
DROP TABLE pint_presses;
DROP TABLE chat_events;
DROP TABLE group_rooms;
DROP TABLE coach_turns;
DROP TABLE turn_leases;
DROP TABLE coach_threads;
ALTER TABLE groups DROP COLUMN banter;
