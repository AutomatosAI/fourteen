-- Cheers, and who's training (PRD-002 US-207).
--
-- cheers: one a member a line: who cheered a friend's line, and when. It goes with the line and
--   with the membership; leaving the group and delete all take a member's cheers back.
-- cheers_pushed: that a member's cheer of a line has been pushed to its member, once ever: a cheer
--   taken back and given again pushes nothing more. It goes with the line and with the membership.
-- chat_events: a plan is its `plan` line, one a member a day (the day it is for), changed in place
--   and taken back with it. Plans older than 7 days are deleted by the jobs.

-- Up Migration

CREATE TABLE cheers (
  event_id    uuid NOT NULL REFERENCES chat_events (id) ON DELETE CASCADE,
  member_id   uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  cheered_at  timestamptz NOT NULL,
  PRIMARY KEY (event_id, member_id)
);

CREATE INDEX cheers_by_member ON cheers (member_id);

CREATE TABLE cheers_pushed (
  event_id   uuid NOT NULL REFERENCES chat_events (id) ON DELETE CASCADE,
  member_id  uuid NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  PRIMARY KEY (event_id, member_id)
);

CREATE INDEX cheers_pushed_by_member ON cheers_pushed (member_id);
CREATE UNIQUE INDEX chat_events_one_plan ON chat_events (member_id, day) WHERE type = 'plan';
CREATE INDEX chat_events_plans_by_day ON chat_events (group_id, day) WHERE type = 'plan';

-- Down Migration

DROP INDEX chat_events_plans_by_day;
DROP INDEX chat_events_one_plan;
DROP TABLE cheers_pushed;
DROP TABLE cheers;
