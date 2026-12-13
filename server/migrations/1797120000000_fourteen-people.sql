-- Fourteen's people. node-pg-migrate applies the part under "Up Migration" once, on boot or by
-- `npm run migrate` (server/src/migrate.ts); the tests apply the same text to an in-process
-- Postgres.
-- What is kept about a person: the id Automatos will know them by (`fourteen:` and a random id),
-- their Clerk user id (the account they sign in with; Clerk holds their email, this table does
-- not), and when the row was made. No name, email or device id.

-- Up Migration

CREATE TABLE people (
  id             text PRIMARY KEY
                   CONSTRAINT people_id_shape CHECK (id ~ '^fourteen:[A-Za-z0-9_-]{24}$'),
  clerk_user_id  text NOT NULL UNIQUE
                   CONSTRAINT people_clerk_user_id_shape CHECK (clerk_user_id ~ '^[A-Za-z0-9_-]{1,128}$'),
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- Down Migration

DROP TABLE people;
