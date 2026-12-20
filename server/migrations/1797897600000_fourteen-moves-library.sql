-- The moves library (PRD-006; docs/api.md, "The moves library"): every move of Fourteen's own copy
-- of wger that may be shown, read from the copy a page at a time (src/library/job.ts), and the
-- pictures read from it when a person first opens a move. Nothing here is about a person, so leaving
-- a group and delete all have nothing to remove.
--
-- library_moves: one a wger exercise in the copy: its English name (and `name_key`, the name as a
--   move's name is looked up), its muscles, the muscles it works besides and its kit, its steps as
--   plain-text lines or null, the credit of its words, and the picture it uses (wger's uuid for it,
--   its address on the copy and its credit), or none. `read_at` is when the copy last gave it: a
--   move the copy no longer gives is deleted when a round of reading ends.
-- library_pictures: a picture's bytes as the copy sent them, by wger's uuid for it. `id` is what the
--   phone asks for by (GET /v1/moves/pictures/{id}). Deleted once no move uses it.
-- library_reads: one row: the offset the next page is read from (null between rounds), when the
--   round began, and how long no server reads another page (`hold_until`): the claim that keeps the
--   job on one server at a time (src/library/store.ts).

-- Up Migration

CREATE TABLE library_moves (
  wger_exercise    integer PRIMARY KEY CONSTRAINT library_moves_id CHECK (wger_exercise > 0),
  name             text NOT NULL CONSTRAINT library_moves_name CHECK (char_length(name) BETWEEN 1 AND 100),
  name_key         text NOT NULL,
  muscles          text[] NOT NULL,
  also             text[] NOT NULL,
  kit              text[] NOT NULL,
  words_author     text NOT NULL CONSTRAINT library_moves_words_author CHECK (words_author <> ''),
  words_licence    text NOT NULL CONSTRAINT library_moves_words_licence CHECK (words_licence <> ''),
  steps            jsonb CONSTRAINT library_moves_steps CHECK (steps IS NULL OR (jsonb_typeof(steps) = 'array' AND jsonb_array_length(steps) BETWEEN 1 AND 20)),
  picture          uuid,
  picture_address  text,
  picture_author   text,
  picture_licence  text,
  source           text NOT NULL,
  read_at          timestamptz NOT NULL,
  CONSTRAINT library_moves_picture_whole CHECK (
    (picture IS NULL AND picture_address IS NULL AND picture_author IS NULL AND picture_licence IS NULL)
    OR (picture IS NOT NULL AND picture_address <> '' AND picture_author <> '' AND picture_licence <> '')
  )
);

CREATE INDEX library_moves_by_name ON library_moves (name_key, wger_exercise);
CREATE INDEX library_moves_by_picture ON library_moves (picture);

CREATE TABLE library_pictures (
  id          uuid PRIMARY KEY,
  picture     uuid NOT NULL UNIQUE,
  bytes       bytea NOT NULL CONSTRAINT library_pictures_size CHECK (octet_length(bytes) BETWEEN 1 AND 1048576),
  media_type  text NOT NULL CONSTRAINT library_pictures_type CHECK (media_type IN ('image/jpeg', 'image/png')),
  width       integer NOT NULL CONSTRAINT library_pictures_width CHECK (width BETWEEN 1 AND 800),
  height      integer NOT NULL CONSTRAINT library_pictures_height CHECK (height BETWEEN 1 AND 800),
  fetched_at  timestamptz NOT NULL
);

CREATE TABLE library_reads (
  one               boolean PRIMARY KEY DEFAULT true CONSTRAINT library_reads_one CHECK (one),
  next_offset       integer CONSTRAINT library_reads_offset CHECK (next_offset >= 0),
  round_started_at  timestamptz NOT NULL,
  hold_until        timestamptz NOT NULL
);

-- Down Migration

DROP TABLE library_reads;
DROP TABLE library_pictures;
DROP TABLE library_moves;
