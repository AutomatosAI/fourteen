-- Fixes from the server's review (docs/api.md).
--
-- chat_events, room_posts: an index on the member, read for every chat page of a person who has
--   blocked someone, and when a person leaves or deletes everything. Nothing is deployed, so the
--   tables are empty and a plain CREATE INDEX is right.
-- turn_leases: a third kind, 'consent': POST /v1/consent holds it while it records the consent in
--   Automatos, so delete all never erases the person there while that call is still running.
-- request_marks: a request of a person's that writes in Automatos and may run beside others of
--   theirs (a group post with no coach), one row a request: taken only while the person's delete
--   all has not begun, deleted when the request ends, and of no weight once expires_at has passed
--   (a server that stopped mid-request). Delete all waits for every one, as for a lease.
-- pint_presses: answered, the presses Auto answered, for the most it answers a member in a day.
-- rooms_owed: a call to a group's room in Automatos the server still owes, written in the same
--   transaction as the change that makes it owed, and deleted once Automatos has taken it:
--   'delete' (the group has gone with its last member: no group id) or 'sync' (a member left or
--   was removed: the room is put in step with the group). The jobs try it again, further apart each
--   time, until it is done; one owed for 7 days is logged as an error once a day (warned_at). No
--   person id and no name.

-- Up Migration

CREATE INDEX IF NOT EXISTS chat_events_by_member ON chat_events (member_id);
CREATE INDEX IF NOT EXISTS room_posts_by_member ON room_posts (member_id);

ALTER TABLE turn_leases DROP CONSTRAINT turn_leases_kind_known;
ALTER TABLE turn_leases ADD CONSTRAINT turn_leases_kind_known CHECK (kind IN ('turn', 'forget', 'consent'));

CREATE TABLE request_marks (
  token       uuid PRIMARY KEY,
  person_id   text NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  expires_at  timestamptz NOT NULL
);

CREATE INDEX request_marks_by_person ON request_marks (person_id, expires_at);

ALTER TABLE pint_presses ADD COLUMN answered boolean NOT NULL DEFAULT false;

CREATE TABLE rooms_owed (
  room_id      text NOT NULL CONSTRAINT rooms_owed_room_id_shape CHECK (room_id ~ '^[A-Za-z0-9-]{1,128}$'),
  kind         text NOT NULL CONSTRAINT rooms_owed_kind_known CHECK (kind IN ('delete', 'sync')),
  group_id     uuid REFERENCES groups (id) ON DELETE CASCADE,
  owed_since   timestamptz NOT NULL,
  tries        integer NOT NULL DEFAULT 0 CONSTRAINT rooms_owed_tries_range CHECK (tries >= 0),
  next_try_at  timestamptz NOT NULL,
  warned_at    timestamptz,
  PRIMARY KEY (room_id, kind),
  CONSTRAINT rooms_owed_group CHECK ((kind = 'sync') = (group_id IS NOT NULL))
);

CREATE INDEX rooms_owed_due ON rooms_owed (next_try_at);

-- Down Migration

DROP TABLE rooms_owed;
ALTER TABLE pint_presses DROP COLUMN answered;
DROP TABLE request_marks;
DELETE FROM turn_leases WHERE kind = 'consent';
ALTER TABLE turn_leases DROP CONSTRAINT turn_leases_kind_known;
ALTER TABLE turn_leases ADD CONSTRAINT turn_leases_kind_known CHECK (kind IN ('turn', 'forget'));
DROP INDEX IF EXISTS room_posts_by_member;
DROP INDEX IF EXISTS chat_events_by_member;
