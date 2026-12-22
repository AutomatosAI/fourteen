-- Where a check-in read from a phone's health store came from (docs/api.md, "What a mentioned coach
-- is given"): nothing read from Health Connect is given to a coach, so the server has to know it.
--
-- origin: 'health_connect' for one an Android phone read from Health Connect; null for every other,
--   so every row before this migration counts as Apple Health or typed, as it did. It is never
--   answered to an app.
-- typed: the session the person had typed for the day, when a Health Connect one took its place (the
--   group sees the newer one, as before; a coach is given the typed one). Its start, its minutes
--   and its type, and nothing else. It goes with the row.
--
-- Two columns with no default: no row is rewritten and nothing is locked for longer than adding them.

-- Up Migration

ALTER TABLE check_ins
  ADD COLUMN origin text,
  ADD COLUMN typed jsonb;
ALTER TABLE check_ins
  ADD CONSTRAINT check_ins_origin_known CHECK (origin IS NULL OR (origin = 'health_connect' AND source = 'health')),
  ADD CONSTRAINT check_ins_typed_under_health_connect CHECK (typed IS NULL OR origin IS NOT NULL);

-- Down Migration

ALTER TABLE check_ins
  DROP COLUMN typed,
  DROP COLUMN origin;
