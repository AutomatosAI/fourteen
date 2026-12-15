-- The book (PRD-002 US-204 and US-205): a person's own workouts and recipes, and the ones they have
-- shared with their group.
--
-- book_items: one a workout or recipe a person kept: its kind, its content (the shape docs/api.md
--   gives, checked on the way in), who wrote it (`trainer`, `chef`, `app` for one that came with
--   the app, or null for the person), and while it is in the group's book, the membership that
--   shared it and when. It goes with the person (ON DELETE CASCADE); leaving the group takes it out
--   of the book (shared_member_id set to null by the server, and by the database should the
--   membership's row go).
-- chat_events: one `book` line an item, found by the item's id.
-- draft_receipts: the server's witness of a coach's draft (src/drafts/receipts.ts): the person, the
--   coach, the kind, a hash of the content and when; no word. An item is kept as the coach's only
--   when its content matches one of the person's from the last day. Deleted after a day by the jobs,
--   and with the person (ON DELETE CASCADE).

-- Up Migration

CREATE TABLE book_items (
  id                uuid PRIMARY KEY,
  person_id         text NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  kind              text NOT NULL CONSTRAINT book_items_kind_known CHECK (kind IN ('workout', 'recipe')),
  content           jsonb NOT NULL CONSTRAINT book_items_content_size CHECK (octet_length(content::text) <= 16384),
  written_by        text CONSTRAINT book_items_written_by_known CHECK (written_by IN ('trainer', 'chef', 'app')),
  created_at        timestamptz NOT NULL,
  shared_member_id  uuid REFERENCES members (id) ON DELETE SET NULL,
  shared_at         timestamptz,
  CONSTRAINT book_items_shared CHECK (shared_member_id IS NULL OR shared_at IS NOT NULL)
);

CREATE INDEX book_items_by_person ON book_items (person_id, created_at);
CREATE INDEX book_items_by_member ON book_items (shared_member_id) WHERE shared_member_id IS NOT NULL;
CREATE UNIQUE INDEX chat_events_one_book_line ON chat_events ((data ->> 'itemId')) WHERE type = 'book';

CREATE TABLE draft_receipts (
  person_id     text NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  coach         text NOT NULL CONSTRAINT draft_receipts_coach_known CHECK (coach IN ('trainer', 'chef')),
  kind          text NOT NULL CONSTRAINT draft_receipts_kind_known CHECK (kind IN ('workout', 'recipe')),
  content_hash  text NOT NULL CONSTRAINT draft_receipts_hash CHECK (content_hash ~ '^[0-9a-f]{64}$'),
  made_at       timestamptz NOT NULL,
  PRIMARY KEY (person_id, coach, content_hash)
);

CREATE INDEX draft_receipts_by_time ON draft_receipts (made_at);

-- Down Migration

DROP TABLE draft_receipts;
DROP INDEX chat_events_one_book_line;
DROP TABLE book_items;
