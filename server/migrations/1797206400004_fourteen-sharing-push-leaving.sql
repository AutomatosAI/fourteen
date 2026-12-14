-- What the group sees, push, leaving, delete all, block and report (docs/api.md).
--
-- people: a person's push settings (friends' check-ins, quiet hours as minutes of the group's day,
--   quiet_on false for none), and the marks of a delete-all: erasing_at (begun), the steps done
--   (automatos_erased_at, clerk_deleted_at) and erase_claimed_at (a run holding it, so two never
--   run one at once).
-- members: the member's sharing switches and their mute of the group, kept on the membership.
-- chat_events: a `left` line; a line taken back for a person whose data was deleted keeps no
--   member and no day (a tombstone, so a poll can still say it went).
-- group_bans: a person the owner removed, who cannot join that group again.
-- room_posts: which member wrote each message the server posted into a room (no words), so a
--   quote of a blocked person can be hidden.
-- blocks: by person, both ways cascading.
-- push_tokens: Expo push tokens, each the last registrant's.
-- pushes: what was pushed to a person (kind and time, never words), for the day's cap and the
--   15-minute rule; kept two days.
-- push_tickets: Expo's ticket for each push to a token, kept until its receipt is read (about 15
--   minutes later).
-- push_days: the once-a-day pushes a group was sent (the claim for trained_today).
-- erased_accounts: for a Clerk account whose data was deleted, a SHA-256 of its Clerk user id (never
--   the id) until no session token made before the delete can still be accepted, so such a token
--   is refused and makes no new person; then the row goes (the jobs).
-- reports: what a person reported. The reporter and the author go when they delete their data
--   (SET NULL); the words stay until the report's own time is up.

-- Up Migration

ALTER TABLE people
  ADD COLUMN friends_check_ins boolean NOT NULL DEFAULT true,
  ADD COLUMN quiet_on boolean NOT NULL DEFAULT true,
  ADD COLUMN quiet_from smallint NOT NULL DEFAULT 1320
    CONSTRAINT people_quiet_from_range CHECK (quiet_from BETWEEN 0 AND 1439),
  ADD COLUMN quiet_to smallint NOT NULL DEFAULT 420
    CONSTRAINT people_quiet_to_range CHECK (quiet_to BETWEEN 0 AND 1439),
  ADD COLUMN erasing_at timestamptz,
  ADD COLUMN automatos_erased_at timestamptz,
  ADD COLUMN clerk_deleted_at timestamptz,
  ADD COLUMN erase_claimed_at timestamptz,
  ADD CONSTRAINT people_quiet_window CHECK (quiet_from <> quiet_to);

CREATE INDEX people_erasing ON people (erasing_at) WHERE erasing_at IS NOT NULL;

ALTER TABLE members
  ADD COLUMN shares_check_ins boolean NOT NULL DEFAULT true,
  ADD COLUMN shares_dry_days boolean NOT NULL DEFAULT true,
  ADD COLUMN tell_on_check_in boolean NOT NULL DEFAULT true,
  ADD COLUMN muted boolean NOT NULL DEFAULT false;

ALTER TABLE chat_events DROP CONSTRAINT chat_events_type_known;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_type_known
  CHECK (type IN ('check_in', 'pint', 'joined', 'left', 'crown', 'round_up'));
ALTER TABLE chat_events DROP CONSTRAINT chat_events_member_line;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_member_line
  CHECK (type IN ('crown', 'round_up') OR member_id IS NOT NULL OR removed_at IS NOT NULL);
ALTER TABLE chat_events DROP CONSTRAINT chat_events_check_in_day;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_check_in_day
  CHECK (type <> 'check_in' OR day IS NOT NULL OR removed_at IS NOT NULL);

CREATE TABLE group_bans (
  group_id    uuid NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
  person_id   text NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  banned_at   timestamptz NOT NULL,
  PRIMARY KEY (group_id, person_id)
);

CREATE TABLE room_posts (
  message_id  text PRIMARY KEY CONSTRAINT room_posts_message_id_shape CHECK (char_length(message_id) BETWEEN 1 AND 256),
  group_id    uuid NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
  member_id   uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  posted_at   timestamptz NOT NULL
);

CREATE INDEX room_posts_by_group ON room_posts (group_id, posted_at);

CREATE TABLE blocks (
  blocker_id  text NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  blocked_id  text NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  blocked_at  timestamptz NOT NULL,
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT blocks_not_oneself CHECK (blocker_id <> blocked_id)
);

CREATE INDEX blocks_by_blocked ON blocks (blocked_id);

CREATE TABLE push_tokens (
  token       text PRIMARY KEY
                CONSTRAINT push_tokens_token_shape CHECK (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{1,200}\]$'),
  person_id   text NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  platform    text NOT NULL CONSTRAINT push_tokens_platform_known CHECK (platform IN ('ios', 'android')),
  updated_at  timestamptz NOT NULL
);

CREATE INDEX push_tokens_by_person ON push_tokens (person_id, updated_at);

CREATE TABLE pushes (
  id         uuid PRIMARY KEY,
  person_id  text NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  kind       text NOT NULL
               CONSTRAINT pushes_kind_known CHECK (kind IN ('mention', 'message', 'check_in', 'pint', 'round_up', 'trained_today')),
  day        date NOT NULL,
  sent_at    timestamptz NOT NULL
);

CREATE INDEX pushes_by_person ON pushes (person_id, sent_at);

CREATE TABLE push_tickets (
  ticket_id       text PRIMARY KEY CONSTRAINT push_tickets_ticket_id_shape CHECK (ticket_id ~ '^[A-Za-z0-9-]{1,128}$'),
  person_id       text NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  token           text NOT NULL,
  receipt_due_at  timestamptz NOT NULL,
  claimed_at      timestamptz
);

CREATE INDEX push_tickets_due ON push_tickets (receipt_due_at);

CREATE TABLE push_days (
  group_id  uuid NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
  day       date NOT NULL,
  kind      text NOT NULL CONSTRAINT push_days_kind_known CHECK (kind IN ('trained_today')),
  PRIMARY KEY (group_id, day, kind)
);

CREATE TABLE erased_accounts (
  clerk_hash  text PRIMARY KEY CONSTRAINT erased_accounts_hash_shape CHECK (clerk_hash ~ '^[0-9a-f]{64}$'),
  kept_until  timestamptz NOT NULL
);

CREATE INDEX erased_accounts_by_time ON erased_accounts (kept_until);

CREATE TABLE reports (
  id                 uuid PRIMARY KEY,
  reporter_id        text REFERENCES people (id) ON DELETE SET NULL,
  group_id           uuid REFERENCES groups (id) ON DELETE SET NULL,
  target             text NOT NULL CONSTRAINT reports_target_known CHECK (target IN ('message', 'event', 'private_reply')),
  target_id          text NOT NULL CONSTRAINT reports_target_id_shape CHECK (char_length(target_id) BETWEEN 1 AND 256),
  author_person_id   text REFERENCES people (id) ON DELETE SET NULL,
  author_coach       text CONSTRAINT reports_author_coach_known CHECK (author_coach IN ('auto', 'trainer', 'chef')),
  words              text CONSTRAINT reports_words_length CHECK (char_length(words) <= 4000),
  reason             text NOT NULL
                       CONSTRAINT reports_reason_known CHECK (reason IN ('harmful', 'offensive', 'inaccurate', 'privacy', 'other')),
  note               text CONSTRAINT reports_note_length CHECK (char_length(note) <= 500),
  automatos_status   text CONSTRAINT reports_automatos_status_known CHECK (automatos_status IN ('received', 'already_received')),
  reported_at        timestamptz NOT NULL
);

CREATE INDEX reports_by_reporter ON reports (reporter_id, reported_at);
CREATE INDEX reports_by_time ON reports (reported_at);
CREATE UNIQUE INDEX reports_once_a_person ON reports (reporter_id, target, target_id) WHERE reporter_id IS NOT NULL;

-- Down Migration

DROP TABLE reports;
DROP TABLE erased_accounts;
DROP TABLE push_days;
DROP TABLE push_tickets;
DROP TABLE pushes;
DROP TABLE push_tokens;
DROP TABLE blocks;
DROP TABLE room_posts;
DROP TABLE group_bans;
ALTER TABLE chat_events DROP CONSTRAINT chat_events_check_in_day;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_check_in_day CHECK (type <> 'check_in' OR day IS NOT NULL);
ALTER TABLE chat_events DROP CONSTRAINT chat_events_member_line;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_member_line CHECK (type IN ('crown', 'round_up') OR member_id IS NOT NULL);
ALTER TABLE chat_events DROP CONSTRAINT chat_events_type_known;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_type_known CHECK (type IN ('check_in', 'pint', 'joined', 'crown', 'round_up'));
ALTER TABLE members DROP COLUMN muted, DROP COLUMN tell_on_check_in, DROP COLUMN shares_dry_days, DROP COLUMN shares_check_ins;
DROP INDEX people_erasing;
ALTER TABLE people DROP CONSTRAINT people_quiet_window, DROP COLUMN erase_claimed_at, DROP COLUMN clerk_deleted_at,
  DROP COLUMN automatos_erased_at, DROP COLUMN erasing_at, DROP COLUMN quiet_to, DROP COLUMN quiet_from,
  DROP COLUMN quiet_on, DROP COLUMN friends_check_ins;
