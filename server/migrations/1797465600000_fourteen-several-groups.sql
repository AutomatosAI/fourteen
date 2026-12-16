-- More than one group for one person (PRD-003 US-301; docs/api.md, "More than one group").
--
-- members: members_one_current_group goes. In its place, one current membership for each person
--   and group (members_one_current_membership), and members_person_cap: a trigger that takes the
--   person's row lock and counts their current memberships, so a sixth is refused however many
--   joins or starts race, as members_cap does for a group's 20. Check-ins, dry answers, targets and
--   pint presses stay on the membership, one row in each group, so leaving one group deletes that
--   group's copy and no other.
-- book_shares: an item of a person's book shared into a group, one row for each group it is in
--   (the membership that shared it, and when), in place of book_items.shared_member_id and
--   shared_at. The rows there are carried over. A share goes with its item, and with its
--   membership's row; leaving a group takes the membership's shares out of that group's book.
-- chat_events: one `book` line for each item AND group (chat_events_one_book_line), so an item
--   shared into two groups has a line in each.
--
-- Down puts back one current group a person: every current membership but the one joined first is
-- ended (its rows stay, on an ended membership), and one share an item (the latest), with one
-- `book` line an item.

-- Up Migration

DROP INDEX members_one_current_group;
CREATE UNIQUE INDEX members_one_current_membership ON members (person_id, group_id) WHERE left_at IS NULL;

CREATE FUNCTION members_person_cap() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.left_at IS NULL THEN
    PERFORM 1 FROM people WHERE id = NEW.person_id FOR UPDATE;
    IF (SELECT count(*) FROM members WHERE person_id = NEW.person_id AND left_at IS NULL AND id <> NEW.id) >= 5 THEN
      RAISE EXCEPTION 'a person is in at most 5 groups'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'members_person_cap', TABLE = 'members';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER members_person_cap BEFORE INSERT OR UPDATE OF person_id, left_at ON members
  FOR EACH ROW EXECUTE FUNCTION members_person_cap();

CREATE TABLE book_shares (
  item_id    uuid NOT NULL REFERENCES book_items (id) ON DELETE CASCADE,
  member_id  uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  shared_at  timestamptz NOT NULL,
  PRIMARY KEY (item_id, member_id)
);

CREATE INDEX book_shares_by_member ON book_shares (member_id);

INSERT INTO book_shares (item_id, member_id, shared_at)
  SELECT id, shared_member_id, shared_at FROM book_items WHERE shared_member_id IS NOT NULL;

DROP INDEX book_items_by_member;
ALTER TABLE book_items DROP CONSTRAINT book_items_shared, DROP COLUMN shared_member_id, DROP COLUMN shared_at;

DROP INDEX chat_events_one_book_line;
CREATE UNIQUE INDEX chat_events_one_book_line ON chat_events ((data ->> 'itemId'), group_id) WHERE type = 'book';

-- Down Migration

DROP INDEX chat_events_one_book_line;
DELETE FROM chat_events e
 WHERE e.type = 'book'
   AND EXISTS (SELECT 1 FROM chat_events o WHERE o.type = 'book' AND o.data ->> 'itemId' = e.data ->> 'itemId' AND o.seq > e.seq);
CREATE UNIQUE INDEX chat_events_one_book_line ON chat_events ((data ->> 'itemId')) WHERE type = 'book';

ALTER TABLE book_items
  ADD COLUMN shared_member_id uuid REFERENCES members (id) ON DELETE SET NULL,
  ADD COLUMN shared_at timestamptz,
  ADD CONSTRAINT book_items_shared CHECK (shared_member_id IS NULL OR shared_at IS NOT NULL);
UPDATE book_items b SET shared_member_id = s.member_id, shared_at = s.shared_at
  FROM (SELECT DISTINCT ON (item_id) item_id, member_id, shared_at FROM book_shares ORDER BY item_id, shared_at DESC, member_id) s
 WHERE s.item_id = b.id;
CREATE INDEX book_items_by_member ON book_items (shared_member_id) WHERE shared_member_id IS NOT NULL;
DROP TABLE book_shares;

DROP TRIGGER members_person_cap ON members;
DROP FUNCTION members_person_cap();
DROP INDEX members_one_current_membership;
UPDATE members m SET left_at = greatest(now(), m.joined_at)
 WHERE m.left_at IS NULL
   AND EXISTS (SELECT 1 FROM members o WHERE o.person_id = m.person_id AND o.left_at IS NULL AND (o.joined_at, o.id) < (m.joined_at, m.id));
CREATE UNIQUE INDEX members_one_current_group ON members (person_id) WHERE left_at IS NULL;
