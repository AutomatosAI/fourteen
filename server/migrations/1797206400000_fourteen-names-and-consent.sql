-- A person's display name, and their consent to the wording of what leaves the phone.
--
-- display_name: what the group calls the person; null until they set it. The server checks the
-- full rule (Unicode letters, digits, space, . ' ’ -: src/text/names.ts); the database holds what
-- does not depend on the locale: 1 to 40 characters, no space at either end, no control character.
--
-- consents: one row per person and wording version they agreed to. agreed_at is when they agreed
-- (the server's record, written first); automatos_recorded_at is when Automatos took the consent
-- record, null until it has. A person has agreed to a version only when both are set.

-- Up Migration

ALTER TABLE people
  ADD COLUMN display_name text
    CONSTRAINT people_display_name_shape CHECK (
      char_length(display_name) BETWEEN 1 AND 40
      AND display_name = btrim(display_name)
      AND display_name !~ '[[:cntrl:]]'
    );

CREATE TABLE consents (
  person_id              text NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  version                text NOT NULL
                           CONSTRAINT consents_version_shape CHECK (version ~ '^[0-9]{4}-[0-9]{2}$'),
  agreed_at              timestamptz NOT NULL,
  automatos_recorded_at  timestamptz,
  PRIMARY KEY (person_id, version),
  CONSTRAINT consents_recorded_after_agreed CHECK (automatos_recorded_at IS NULL OR automatos_recorded_at >= agreed_at)
);

-- Down Migration

DROP TABLE consents;
ALTER TABLE people DROP COLUMN display_name;
