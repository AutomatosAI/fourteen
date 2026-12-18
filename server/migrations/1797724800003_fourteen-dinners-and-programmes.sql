-- Chef's dinners for a week and Trainer's programmes (PRD-004 US-404 and US-411; docs/api.md, "Chef's
-- dinners" and "Programmes"). Both are the person's, not a group's: nothing here names a membership, so
-- leaving a group leaves them, and they go with the person (ON DELETE CASCADE).
--
-- dinner_weeks: one a person a week: the week's Monday, the dinners and the one shopping list (the shape
--   docs/api.md gives, checked on the way in), who wrote them (`chef` only when a receipt proves it,
--   else null for the person) and when they were kept. Deleted 14 days after the week by the jobs.
--   The list's ticks are on the phone, never here.
-- programmes: at most five a person (counted under a lock on the person's row: src/programmes/store.ts).
--   How far the person has stepped up is on the phone, never here.
-- draft_receipts takes both kinds already (1797724800000_fourteen-week-ahead-lines.sql).

-- Up Migration

CREATE TABLE dinner_weeks (
  person_id    text NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  week_monday  date NOT NULL CONSTRAINT dinner_weeks_monday CHECK (extract(isodow FROM week_monday) = 1),
  content      jsonb NOT NULL CONSTRAINT dinner_weeks_content_size CHECK (octet_length(content::text) <= 49152),
  written_by   text CONSTRAINT dinner_weeks_written_by_known CHECK (written_by IN ('chef')),
  kept_at      timestamptz NOT NULL,
  PRIMARY KEY (person_id, week_monday)
);

CREATE INDEX dinner_weeks_by_week ON dinner_weeks (week_monday);

CREATE TABLE programmes (
  id          uuid PRIMARY KEY,
  person_id   text NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  content     jsonb NOT NULL CONSTRAINT programmes_content_size CHECK (octet_length(content::text) <= 49152),
  written_by  text CONSTRAINT programmes_written_by_known CHECK (written_by IN ('trainer')),
  created_at  timestamptz NOT NULL
);

CREATE INDEX programmes_by_person ON programmes (person_id, created_at);

-- Down Migration

DROP TABLE programmes;
DROP TABLE dinner_weeks;
