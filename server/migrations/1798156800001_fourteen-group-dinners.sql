-- A group's dinners (PRD-009 US-904; docs/api.md, "A group's dinners"): the tables, and the event line
-- and the report they add.
--
-- group_dinners: one a group a week: a copy of the week's dinners a member shared (`member_id`), as they
--   kept them (dinner_weeks), with who wrote them. It goes with that membership, its list with it, and 14
--   days after the week by the jobs. What the member keeps for themselves is never touched.
-- group_dinner_items: the week's one list. `place` is its order. `member_id` is who added it, null for one
--   of the dinners' own list: what a member added goes with their membership. `tick_at` is the time of the
--   last tick or its taking off, so the latest wins; `ticked_by` is null when nobody has, or when the one
--   who did has gone (the tick stays).
-- chat_events: `dinners_shared`, a member's, one a group a week (week_monday is the week's Monday).
-- reports: `dinners`, a group's dinners for a week.

-- Up Migration

CREATE TABLE group_dinners (
  id           uuid PRIMARY KEY,
  group_id     uuid NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
  week_monday  date NOT NULL CONSTRAINT group_dinners_monday CHECK (extract(isodow FROM week_monday) = 1),
  member_id    uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  content      jsonb NOT NULL CONSTRAINT group_dinners_content_size CHECK (octet_length(content::text) <= 49152),
  written_by   text CONSTRAINT group_dinners_written_by_known CHECK (written_by IN ('chef')),
  shared_at    timestamptz NOT NULL,
  CONSTRAINT group_dinners_one_a_week UNIQUE (group_id, week_monday)
);

CREATE INDEX group_dinners_by_week ON group_dinners (week_monday);
CREATE INDEX group_dinners_by_member ON group_dinners (member_id);

CREATE TABLE group_dinner_items (
  id          uuid PRIMARY KEY,
  dinners_id  uuid NOT NULL REFERENCES group_dinners (id) ON DELETE CASCADE,
  place       integer NOT NULL CONSTRAINT group_dinner_items_place CHECK (place >= 0),
  aisle       text NOT NULL CONSTRAINT group_dinner_items_aisle_known
              CHECK (aisle IN ('veg_and_fruit', 'meat_and_fish', 'dairy_and_eggs', 'bakery', 'tins_and_jars',
                               'dry_goods', 'frozen', 'herbs_and_spices', 'other')),
  item        text NOT NULL CONSTRAINT group_dinner_items_item CHECK (char_length(item) BETWEEN 1 AND 60),
  amount      text CONSTRAINT group_dinner_items_amount CHECK (char_length(amount) BETWEEN 1 AND 30),
  member_id   uuid REFERENCES members (id) ON DELETE CASCADE,
  ticked      boolean NOT NULL DEFAULT false,
  ticked_by   uuid REFERENCES members (id) ON DELETE SET NULL,
  tick_at     timestamptz,
  CONSTRAINT group_dinner_items_ticked CHECK (NOT ticked OR tick_at IS NOT NULL),
  CONSTRAINT group_dinner_items_ticked_by CHECK (ticked OR ticked_by IS NULL)
);

CREATE INDEX group_dinner_items_by_dinners ON group_dinner_items (dinners_id, place);
CREATE INDEX group_dinner_items_by_member ON group_dinner_items (member_id);
CREATE INDEX group_dinner_items_by_ticker ON group_dinner_items (ticked_by);

ALTER TABLE chat_events DROP CONSTRAINT chat_events_type_known;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_type_known
  CHECK (type IN ('check_in', 'pint', 'joined', 'left', 'crown', 'round_up', 'season',
                  'book', 'plan', 'challenge_set', 'challenge_done', 'photo',
                  'week_planned', 'big_night', 'league', 'league_crown', 'goal_set', 'goal_reached', 'together',
                  'dinners_shared'));
ALTER TABLE chat_events ADD CONSTRAINT chat_events_dinners_week
  CHECK (type <> 'dinners_shared' OR week_monday IS NOT NULL OR removed_at IS NOT NULL);
CREATE UNIQUE INDEX chat_events_one_dinners_shared ON chat_events (group_id, week_monday)
  WHERE type = 'dinners_shared' AND removed_at IS NULL;

ALTER TABLE reports DROP CONSTRAINT reports_target_known;
ALTER TABLE reports ADD CONSTRAINT reports_target_known
  CHECK (target IN ('message', 'event', 'private_reply', 'book', 'team', 'library', 'together', 'dinners'));

-- Down Migration

DELETE FROM reports WHERE target = 'dinners';
ALTER TABLE reports DROP CONSTRAINT reports_target_known;
ALTER TABLE reports ADD CONSTRAINT reports_target_known
  CHECK (target IN ('message', 'event', 'private_reply', 'book', 'team', 'library', 'together'));
DELETE FROM chat_events WHERE type = 'dinners_shared';
DROP INDEX chat_events_one_dinners_shared;
ALTER TABLE chat_events DROP CONSTRAINT chat_events_dinners_week;
ALTER TABLE chat_events DROP CONSTRAINT chat_events_type_known;
ALTER TABLE chat_events ADD CONSTRAINT chat_events_type_known
  CHECK (type IN ('check_in', 'pint', 'joined', 'left', 'crown', 'round_up', 'season',
                  'book', 'plan', 'challenge_set', 'challenge_done', 'photo',
                  'week_planned', 'big_night', 'league', 'league_crown', 'goal_set', 'goal_reached', 'together'));
DROP TABLE group_dinner_items;
DROP TABLE group_dinners;
