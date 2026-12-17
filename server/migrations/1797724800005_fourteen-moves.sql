-- Pictures of the moves (PRD-004 US-414; docs/api.md, "Pictures of the moves"): a kept copy of
-- wger's main picture and English steps for each exercise the list names (src/moves/wger-moves.json),
-- each with its credit. Nothing here is about a person, so leaving a group and delete all have
-- nothing to remove.
--
-- move_pictures: one a wger exercise. `id` is what the phone asks for by; a picture whose bytes
--   change gets a new one, so a copy held under the old id is never drawn for the new picture. A
--   licence is always there: a picture with none is never kept.
-- move_steps: one a wger exercise: the steps as a list of plain-text lines, with their own credit.
-- move_fetches: when each exercise was last asked for, and how long no server asks for another
--   (`hold_until`): the claim that keeps the job on one server at a time (src/moves/store.ts).

-- Up Migration

CREATE TABLE move_pictures (
  id             uuid PRIMARY KEY,
  wger_exercise  integer NOT NULL UNIQUE,
  bytes          bytea NOT NULL CONSTRAINT move_pictures_size CHECK (octet_length(bytes) BETWEEN 1 AND 1048576),
  media_type     text NOT NULL CONSTRAINT move_pictures_type CHECK (media_type IN ('image/jpeg', 'image/png')),
  width          integer NOT NULL CONSTRAINT move_pictures_width CHECK (width BETWEEN 1 AND 800),
  height         integer NOT NULL CONSTRAINT move_pictures_height CHECK (height BETWEEN 1 AND 800),
  author         text NOT NULL CONSTRAINT move_pictures_author CHECK (author <> ''),
  licence        text NOT NULL CONSTRAINT move_pictures_licence CHECK (licence <> ''),
  source         text NOT NULL,
  fetched_at     timestamptz NOT NULL
);

CREATE TABLE move_steps (
  wger_exercise  integer PRIMARY KEY,
  steps          jsonb NOT NULL CONSTRAINT move_steps_list CHECK (jsonb_typeof(steps) = 'array' AND jsonb_array_length(steps) BETWEEN 1 AND 20),
  author         text NOT NULL CONSTRAINT move_steps_author CHECK (author <> ''),
  licence        text NOT NULL CONSTRAINT move_steps_licence CHECK (licence <> ''),
  source         text NOT NULL,
  fetched_at     timestamptz NOT NULL
);

CREATE TABLE move_fetches (
  wger_exercise  integer PRIMARY KEY,
  tried_at       timestamptz NOT NULL,
  hold_until     timestamptz NOT NULL
);

-- Down Migration

DROP TABLE move_fetches;
DROP TABLE move_steps;
DROP TABLE move_pictures;
