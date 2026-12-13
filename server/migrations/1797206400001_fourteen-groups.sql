-- Groups, their members, their season and their invite.
--
-- groups: a name (1 to 40 characters, trimmed, no control character or line or paragraph break;
-- the rest of its rule is the server's, text/names.ts) and an IANA time zone. The owner is the member
-- whose role is 'owner'.
-- members: a person in a group. id is the memberId other members see, made for this membership; a
-- person's own id is never shown to anyone else. left_at stays null for now (leaving a group comes
-- later). A person is in one group at a time, a group has one owner, and a group holds at most 20
-- current members: members_cap below takes the group's row lock and counts, so two joins racing for
-- the last place cannot both get in, whatever the code above does.
-- seasons: one a group. The two targets are null while proposed (worked out from the number of
-- members); a number is the owner's own. Days count both ends: 1 to 31 January is 31 days, at most 92.
-- invites: a six-character code (never reused), the group, when it stops working, and when it was
-- cancelled or replaced. At most one invite a group is not cancelled.

-- Up Migration

CREATE TABLE groups (
  id          uuid PRIMARY KEY,
  name        text NOT NULL
                CONSTRAINT groups_name_shape CHECK (
                  char_length(name) BETWEEN 1 AND 40 AND name = btrim(name) AND name !~ '[[:cntrl:]]'
                  AND name !~ U&'[\2028\2029]'
                ),
  time_zone   text NOT NULL
                CONSTRAINT groups_time_zone_shape CHECK (time_zone ~ '^[A-Za-z][A-Za-z0-9_+/-]{0,63}$'),
  created_at  timestamptz NOT NULL
);

CREATE TABLE members (
  id         uuid PRIMARY KEY,
  group_id   uuid NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
  person_id  text NOT NULL REFERENCES people (id) ON DELETE CASCADE,
  role       text NOT NULL CONSTRAINT members_role_known CHECK (role IN ('owner', 'member')),
  joined_at  timestamptz NOT NULL,
  left_at    timestamptz,
  CONSTRAINT members_left_after_joined CHECK (left_at IS NULL OR left_at >= joined_at)
);

CREATE UNIQUE INDEX members_one_current_group ON members (person_id) WHERE left_at IS NULL;
CREATE UNIQUE INDEX members_one_owner ON members (group_id) WHERE role = 'owner' AND left_at IS NULL;
CREATE INDEX members_by_group ON members (group_id) WHERE left_at IS NULL;

CREATE FUNCTION members_cap() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.left_at IS NULL THEN
    PERFORM 1 FROM groups WHERE id = NEW.group_id FOR UPDATE;
    IF (SELECT count(*) FROM members WHERE group_id = NEW.group_id AND left_at IS NULL AND id <> NEW.id) >= 20 THEN
      RAISE EXCEPTION 'a group holds at most 20 people'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'members_group_cap', TABLE = 'members';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER members_cap BEFORE INSERT OR UPDATE OF group_id, left_at ON members
  FOR EACH ROW EXECUTE FUNCTION members_cap();

CREATE TABLE seasons (
  id                uuid PRIMARY KEY,
  group_id          uuid NOT NULL UNIQUE REFERENCES groups (id) ON DELETE CASCADE,
  starts_on         date NOT NULL,
  ends_on           date NOT NULL,
  sessions_target   integer CONSTRAINT seasons_sessions_target_range CHECK (sessions_target BETWEEN 1 AND 1840),
  dry_days_target   integer CONSTRAINT seasons_dry_days_target_range CHECK (dry_days_target BETWEEN 1 AND 1840),
  forfeit           text
                      CONSTRAINT seasons_forfeit_shape CHECK (
                        char_length(forfeit) BETWEEN 1 AND 120 AND forfeit = btrim(forfeit) AND forfeit !~ '[[:cntrl:]]'
                      ),
  CONSTRAINT seasons_length CHECK (ends_on - starts_on BETWEEN 1 AND 91)
);

CREATE TABLE invites (
  code          text PRIMARY KEY
                  CONSTRAINT invites_code_shape CHECK (code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$'),
  group_id      uuid NOT NULL REFERENCES groups (id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL,
  expires_at    timestamptz NOT NULL,
  cancelled_at  timestamptz,
  CONSTRAINT invites_expire_after_made CHECK (expires_at > created_at),
  CONSTRAINT invites_cancelled_after_made CHECK (cancelled_at IS NULL OR cancelled_at >= created_at)
);

CREATE UNIQUE INDEX invites_one_open ON invites (group_id) WHERE cancelled_at IS NULL;

-- Down Migration

DROP TABLE invites;
DROP TABLE seasons;
DROP TRIGGER members_cap ON members;
DROP FUNCTION members_cap();
DROP TABLE members;
DROP TABLE groups;
