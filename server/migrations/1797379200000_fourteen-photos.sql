-- Photos (PRD-002 US-209; docs/api.md, "Photos").
--
-- photo_blobs: the pictures' bytes, by key, behind the photo store's port (src/photos/blobs.ts).
--   A row is deleted with the photo or report picture that holds its key (the two triggers below),
--   so deleting a photo's row deletes its picture, on every path: a direct delete, or a cascade from
--   its person, membership, group or check-in.
-- photos: one picture a person uploaded. Never the bytes; never a place, a time it was taken or a
--   device. client_key makes the upload safe to send twice. Until it is attached (attached_at) only
--   its person can read it, and a job deletes it after a day. Attached, it is one of:
--     chat      a `photo` event line in the group's chat (member_id, group_id; line_id names the line);
--     check_in  the picture on a member's check-in for a day (member_id, group_id, day): it goes
--               with the check-in (the foreign key on check_ins);
--     coach     sent with a turn to Chef (no group): only its person reads it;
--     message   sent with a post in the group's room that mentions a coach (message_id).
--   Every photo goes after 90 days (the jobs), when its person leaves the group or deletes everything.
-- photo_uploads: when each upload was taken and its size, for the per-person limits; kept a day.
-- report_pictures: the picture a report keeps of the photo it names, a copy of its bytes under its
--   own key, kept as long as the report (deleted with it).
-- chat_events: a `photo` line. The type list holds every type the other migrations of this wave
--   add (season, book, plan, challenge_set, challenge_done), so the merge keeps them all.

-- Up Migration

CREATE TABLE photo_blobs (
  key    uuid PRIMARY KEY,
  bytes  bytea NOT NULL CONSTRAINT photo_blobs_size CHECK (octet_length(bytes) BETWEEN 1 AND 2097152)
);

CREATE TABLE photos (
  id           uuid PRIMARY KEY,
  person_id    text NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  client_key   text NOT NULL CONSTRAINT photos_client_key_shape CHECK (client_key ~ '^[A-Za-z0-9-]{1,128}$'),
  width        integer NOT NULL CONSTRAINT photos_width_range CHECK (width BETWEEN 1 AND 4096),
  height       integer NOT NULL CONSTRAINT photos_height_range CHECK (height BETWEEN 1 AND 4096),
  byte_count   integer NOT NULL CONSTRAINT photos_byte_count_range CHECK (byte_count BETWEEN 1 AND 2097152),
  created_at   timestamptz NOT NULL,
  use          text CONSTRAINT photos_use_known CHECK (use IN ('chat', 'check_in', 'coach', 'message')),
  attached_at  timestamptz,
  group_id     uuid REFERENCES groups (id) ON DELETE CASCADE,
  member_id    uuid REFERENCES members (id) ON DELETE CASCADE,
  day          date,
  line_id      uuid,
  message_id   text CONSTRAINT photos_message_id_shape CHECK (message_id ~ '^[A-Za-z0-9-]{1,128}$'),
  alt          text CONSTRAINT photos_alt_length CHECK (char_length(alt) BETWEEN 1 AND 200),
  CONSTRAINT photos_one_key UNIQUE (person_id, client_key),
  CONSTRAINT photos_on_its_check_in FOREIGN KEY (member_id, day) REFERENCES check_ins (member_id, day) ON DELETE CASCADE,
  CONSTRAINT photos_attached CHECK ((use IS NULL) = (attached_at IS NULL)),
  CONSTRAINT photos_in_group CHECK (use NOT IN ('chat', 'check_in', 'message') OR (group_id IS NOT NULL AND member_id IS NOT NULL)),
  CONSTRAINT photos_check_in_day CHECK ((use = 'check_in') = (day IS NOT NULL))
);

CREATE INDEX photos_by_person ON photos (person_id, created_at);
CREATE INDEX photos_by_member ON photos (member_id);
CREATE INDEX photos_by_time ON photos (created_at);
CREATE INDEX photos_by_message ON photos (group_id, message_id) WHERE message_id IS NOT NULL;
CREATE UNIQUE INDEX photos_one_a_check_in ON photos (member_id, day) WHERE use = 'check_in';

CREATE TABLE photo_uploads (
  person_id    text NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  uploaded_at  timestamptz NOT NULL,
  byte_count   integer NOT NULL
);

CREATE INDEX photo_uploads_by_person ON photo_uploads (person_id, uploaded_at);

CREATE TABLE report_pictures (
  report_id  uuid PRIMARY KEY REFERENCES reports (id) ON DELETE CASCADE,
  blob_key   uuid NOT NULL
);

CREATE FUNCTION photo_blob_gone() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM photo_blobs WHERE key = OLD.id;
  RETURN OLD;
END;
$$;

CREATE TRIGGER photos_blob_gone AFTER DELETE ON photos FOR EACH ROW EXECUTE FUNCTION photo_blob_gone();

CREATE FUNCTION report_picture_gone() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM photo_blobs WHERE key = OLD.blob_key;
  RETURN OLD;
END;
$$;

CREATE TRIGGER report_pictures_blob_gone AFTER DELETE ON report_pictures FOR EACH ROW EXECUTE FUNCTION report_picture_gone();

ALTER TABLE chat_events DROP CONSTRAINT chat_events_type_known;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_type_known
  CHECK (type IN ('check_in', 'pint', 'joined', 'left', 'crown', 'round_up', 'season',
                  'book', 'plan', 'challenge_set', 'challenge_done', 'photo'));

-- Down Migration

DELETE FROM chat_events WHERE type = 'photo';
ALTER TABLE chat_events DROP CONSTRAINT chat_events_type_known;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_type_known
  CHECK (type IN ('check_in', 'pint', 'joined', 'left', 'crown', 'round_up', 'season',
                  'book', 'plan', 'challenge_set', 'challenge_done'));
DROP TRIGGER report_pictures_blob_gone ON report_pictures;
DROP FUNCTION report_picture_gone();
DROP TRIGGER photos_blob_gone ON photos;
DROP FUNCTION photo_blob_gone();
DROP TABLE report_pictures;
DROP TABLE photo_uploads;
DROP TABLE photos;
DROP TABLE photo_blobs;
