// A group or invite step the database refused for a reason the app is told: a person already in
// that group, a person in 5 groups already, a full group, a code that does not work, a name another
// member holds. The routes answer each with its own code; any
// other database error stays a fault (500). Read from Postgres's SQLSTATE and the constraint's name
// (server/migrations), never its message.

export type GroupRefusalReason = 'already_in_group' | 'too_many_groups' | 'group_full' | 'invite_not_found' | 'name_taken';

export class GroupRefusal extends Error {
  readonly reason: GroupRefusalReason;

  constructor(reason: GroupRefusalReason) {
    super(`Refused: ${reason}.`);
    this.name = 'GroupRefusal';
    this.reason = reason;
  }
}

const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';

type PgError = Readonly<{ code?: unknown; constraint?: unknown }>;

/** The refusal a database error stands for, or the error itself when it is a fault. */
export function refusalOf(error: unknown): unknown {
  const { code, constraint } = (error ?? {}) as PgError;
  if (code === UNIQUE_VIOLATION && constraint === 'members_one_current_membership') {
    return new GroupRefusal('already_in_group');
  }
  if (code === CHECK_VIOLATION && constraint === 'members_group_cap') return new GroupRefusal('group_full');
  if (code === CHECK_VIOLATION && constraint === 'members_person_cap') return new GroupRefusal('too_many_groups');
  return error;
}
