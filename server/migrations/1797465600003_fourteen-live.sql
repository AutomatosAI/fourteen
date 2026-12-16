-- The chat, live (PRD-003 US-307; docs/api.md, GET /v1/groups/current/chat/live).
--
-- Each trigger below sends NOTIFY on the channel fourteen_chat when something on a group's timeline
-- changes, with the group's id as the payload and nothing else: no member, no person, no word. The
-- server listens on one connection of its own (src/live/), so this works with more than one server.
-- Postgres delivers a notification only when its transaction commits, and folds the same payload
-- sent twice in one transaction into one, so a statement that touches many lines tells once.
--
-- chat_events: any line written, changed (a check-in replaced, a line taken back, a tombstone) or
--   deleted (its group, by cascade), but not a line about the training of a member who does not share
--   check-ins now, or has stepped back: nobody else's timeline shows it, so nobody is told that
--   something happened (chat_line_shown; the same lines chat/visible.ts hides, TRAINING_LINES). The
--   dot beside a group (groups/several.ts marksOf) reads the same function.
-- cheers: a cheer given or taken back, told to the group of the line it is on (a cheer deleted with
--   its line finds no line: the line's own delete has told).
-- photos: a picture a line or a message shows (use chat, check_in or message), added, changed or
--   deleted; one on a check-in only while that check-in shows to others. A picture for a private coach turn has no group and tells nobody.
-- group_rooms: changed_seq moved, which the server does on every write it makes into the room (a
--   post, a coach's reply, the round-up).
-- members: a membership ended (left or removed), or its check-ins switch or Step back changed (their
--   lines come or go in the next read; the two tell the same, so neither can be told from the other).
-- people: a delete all begun, told to the person's current group, so their open stream closes.
--
-- The coaches' "answering" is not a trigger: the server sends it on the channel
-- fourteen_chat_answering when a coach's turn in the group starts and ends (src/live/announce.ts).

-- Up Migration

CREATE FUNCTION chat_live_tell(group_id uuid) RETURNS void LANGUAGE sql AS $$
  SELECT pg_notify('fourteen_chat', group_id::text);
$$;

CREATE FUNCTION chat_line_shown(line_type text, line_member uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT line_member IS NULL OR line_type NOT IN ('check_in', 'plan', 'challenge_done')
      OR EXISTS (SELECT 1 FROM members m WHERE m.id = line_member AND m.shares_check_ins AND m.stepped_back_at IS NULL);
$$;

CREATE FUNCTION chat_events_live() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'INSERT' AND chat_line_shown(OLD.type, OLD.member_id) THEN PERFORM chat_live_tell(OLD.group_id); END IF;
  IF TG_OP <> 'DELETE' AND chat_line_shown(NEW.type, NEW.member_id) THEN PERFORM chat_live_tell(NEW.group_id); END IF;
  RETURN NULL;
END
$$;

CREATE TRIGGER chat_events_live AFTER INSERT OR UPDATE OR DELETE ON chat_events
  FOR EACH ROW EXECUTE FUNCTION chat_events_live();

CREATE FUNCTION cheers_live() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM chat_live_tell(e.group_id)
     FROM chat_events e
    WHERE e.id = CASE WHEN TG_OP = 'DELETE' THEN OLD.event_id ELSE NEW.event_id END;
  RETURN NULL;
END
$$;

CREATE TRIGGER cheers_live AFTER INSERT OR UPDATE OR DELETE ON cheers
  FOR EACH ROW EXECUTE FUNCTION cheers_live();

CREATE FUNCTION photos_live() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'INSERT' AND OLD.group_id IS NOT NULL AND OLD.use IN ('chat', 'check_in', 'message')
     AND (OLD.use <> 'check_in' OR chat_line_shown('check_in', OLD.member_id)) THEN
    PERFORM chat_live_tell(OLD.group_id);
  END IF;
  IF TG_OP <> 'DELETE' AND NEW.group_id IS NOT NULL AND NEW.use IN ('chat', 'check_in', 'message')
     AND (NEW.use <> 'check_in' OR chat_line_shown('check_in', NEW.member_id)) THEN
    PERFORM chat_live_tell(NEW.group_id);
  END IF;
  RETURN NULL;
END
$$;

CREATE TRIGGER photos_live AFTER INSERT OR UPDATE OR DELETE ON photos
  FOR EACH ROW EXECUTE FUNCTION photos_live();

CREATE FUNCTION group_rooms_live() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM chat_live_tell(NEW.group_id);
  RETURN NULL;
END
$$;

CREATE TRIGGER group_rooms_live AFTER UPDATE OF changed_seq ON group_rooms
  FOR EACH ROW WHEN (NEW.changed_seq IS DISTINCT FROM OLD.changed_seq) EXECUTE FUNCTION group_rooms_live();

CREATE FUNCTION members_live() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM chat_live_tell(NEW.group_id);
  RETURN NULL;
END
$$;

CREATE TRIGGER members_live AFTER UPDATE OF left_at, shares_check_ins, stepped_back_at ON members
  FOR EACH ROW
  WHEN (NEW.left_at IS DISTINCT FROM OLD.left_at OR NEW.shares_check_ins IS DISTINCT FROM OLD.shares_check_ins
     OR (NEW.stepped_back_at IS NULL) <> (OLD.stepped_back_at IS NULL))
  EXECUTE FUNCTION members_live();

CREATE FUNCTION people_erasing_live() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM chat_live_tell(m.group_id) FROM members m WHERE m.person_id = NEW.id AND m.left_at IS NULL;
  RETURN NULL;
END
$$;

CREATE TRIGGER people_erasing_live AFTER UPDATE OF erasing_at ON people
  FOR EACH ROW WHEN (OLD.erasing_at IS NULL AND NEW.erasing_at IS NOT NULL)
  EXECUTE FUNCTION people_erasing_live();

-- Down Migration

DROP TRIGGER people_erasing_live ON people;
DROP FUNCTION people_erasing_live();
DROP TRIGGER members_live ON members;
DROP FUNCTION members_live();
DROP TRIGGER group_rooms_live ON group_rooms;
DROP FUNCTION group_rooms_live();
DROP TRIGGER photos_live ON photos;
DROP FUNCTION photos_live();
DROP TRIGGER cheers_live ON cheers;
DROP FUNCTION cheers_live();
DROP TRIGGER chat_events_live ON chat_events;
DROP FUNCTION chat_events_live();
DROP FUNCTION chat_line_shown(text, uuid);
DROP FUNCTION chat_live_tell(uuid);
