-- Physio and Sleep (PRD-003 US-304; docs/api.md, "Coaches").
--
-- coach_threads: a person's private thread can be with any of the five coaches.
-- reports: a report of a coach's private reply or message can name any of the five.
-- Which coaches a server has is its settings' business (src/chat/coaches.ts): the database takes
-- the five fixed names. draft_receipts keeps its two (only Trainer and Chef draft).

-- Up Migration

ALTER TABLE coach_threads DROP CONSTRAINT coach_threads_coach_known;
ALTER TABLE coach_threads ADD CONSTRAINT coach_threads_coach_known
  CHECK (coach IN ('auto', 'trainer', 'chef', 'physio', 'sleep'));

ALTER TABLE reports DROP CONSTRAINT reports_author_coach_known;
ALTER TABLE reports ADD CONSTRAINT reports_author_coach_known
  CHECK (author_coach IN ('auto', 'trainer', 'chef', 'physio', 'sleep'));

-- Down Migration

DELETE FROM coach_threads WHERE coach IN ('physio', 'sleep');
UPDATE reports SET author_coach = NULL WHERE author_coach IN ('physio', 'sleep');
ALTER TABLE reports DROP CONSTRAINT reports_author_coach_known;
ALTER TABLE reports ADD CONSTRAINT reports_author_coach_known CHECK (author_coach IN ('auto', 'trainer', 'chef'));
ALTER TABLE coach_threads DROP CONSTRAINT coach_threads_coach_known;
ALTER TABLE coach_threads ADD CONSTRAINT coach_threads_coach_known CHECK (coach IN ('auto', 'trainer', 'chef'));
