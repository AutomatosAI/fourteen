// The one logger: a JSON line per event, with ids, counts, status codes and timings only. Never a
// token, a header value, a body, an email or a setting's value.
//
// Two guards hold that. The types: an event is one of a fixed list and the fields are a fixed set
// of names, each a number, a boolean or a short id. And at run time: a string field that is not a
// short id (a space, a quote, anything over 128 characters) is written as '?', so even a caller
// that passed words by mistake cannot get them into a line. `person` takes a PersonId only, so a
// Clerk user id cannot be passed where a person's id goes; the Clerk user id is never logged, and
// a session token is too long and too dotted to pass as a short id.

import type { PersonId } from './people/ids.js';

export type LogEvent =
  | 'server.started'
  | 'server.stopping'
  | 'server.fault'
  | 'migrate.done'
  | 'migrate.failed'
  | 'database.fault'
  | 'request'
  | 'request.failed'
  | 'request.refused'
  | 'token.refused'
  | 'clerk.refused'
  | 'limit.reached'
  | 'person.created'
  | 'name.set'
  | 'consent.recorded'
  | 'automatos.failed'
  | 'group.created'
  | 'group.updated'
  | 'season.added'
  | 'season.moved'
  | 'season.begun'
  | 'season.warm_up'
  | 'group.joined'
  | 'invite.created'
  | 'invite.cancelled'
  | 'invite.not_found'
  | 'targets.set'
  | 'dry_day.answered'
  | 'check_in.recorded'
  | 'check_in.deleted'
  | 'coach.turn'
  | 'coach.turn_failed'
  | 'room.made'
  | 'room.synced'
  | 'room.posted'
  | 'room.read_failed'
  | 'room.sync_failed'
  | 'memory.forgotten'
  | 'memories.listed'
  | 'memories.forgotten'
  | 'pint.pressed'
  | 'pint.acknowledged'
  | 'round_up.written'
  | 'round_up.posted'
  | 'round_up.failed'
  | 'crown.written'
  | 'job.failed'
  | 'later.failed'
  | 'sharing.set'
  | 'notifications.set'
  | 'push_token.set'
  | 'push_token.deleted'
  | 'push.sent'
  | 'push.failed'
  | 'push.token_dropped'
  | 'push.receipts'
  | 'group.left'
  | 'member.removed'
  | 'group.gone'
  | 'room.deleted'
  | 'room.owed_failed'
  | 'room.owed_overdue'
  | 'erase.step'
  | 'erase.done'
  | 'erase.failed'
  | 'block.set'
  | 'block.removed'
  | 'report.received'
  | 'report.webhook_failed'
  | 'reports.deleted'
  | 'draft.made'
  | 'draft.failed'
  | 'book.added'
  | 'dinners.kept'
  | 'dinners.deleted'
  | 'dinners.expired'
  | 'programme.kept'
  | 'programme.deleted'
  | 'book.deleted'
  | 'book.shared'
  | 'book.unshared'
  | 'book.copied'
  | 'challenge.set'
  | 'challenge.swapped'
  | 'challenge.done'
  | 'cheer.set'
  | 'cheer.removed'
  | 'plan.set'
  | 'plan.removed'
  | 'plans.deleted'
  | 'week_plan.set'
  | 'week_plan.day_removed'
  | 'week_plans.turned'
  | 'big_night.told'
  | 'big_night.removed'
  | 'big_nights.deleted'
  | 'photo.uploaded'
  | 'photo.attached'
  | 'photo.deleted'
  | 'photos.expired'
  | 'weight_share.set'
  | 'weight_share.removed'
  | 'weight_shares.expired'
  | 'activity_share.set'
  | 'activity_share.removed'
  | 'activity_weeks.expired'
  | 'training_now.told'
  | 'training_now.expired'
  | 'counting.set'
  | 'usage.totalled'
  | 'usage.expired'
  | 'recipe_picture.left_out'
  | 'move.fetched'
  | 'move.fetch_failed'
  | 'catalogue.failed'
  | 'library.read'
  | 'library.read_failed'
  | 'library.read_short'
  | 'library.picture_failed'
  | 'league.created'
  | 'league.joined'
  | 'league.left'
  | 'league.team_removed'
  | 'league_count.set'
  | 'league_crown.written'
  | 'goal.set'
  | 'goal.removed'
  | 'goal_share.set'
  | 'goal_share.removed'
  | 'goals.expired'
  | 'live.listening'
  | 'live.lost'
  | 'live.failed';

export type LogFields = Readonly<{
  requestId?: string;
  person?: PersonId;
  /** A group's id (a UUID): never its name. */
  group?: string;
  route?: string;
  method?: string;
  call?: string;
  /** A coach's fixed name (auto, trainer, chef, physio, sleep). */
  coach?: string;
  status?: number;
  ms?: number;
  count?: number;
  kind?: string;
  sqlState?: string;
}>;

export type LogLevel = 'info' | 'warn' | 'error';

export interface Logger {
  info(event: LogEvent, fields?: LogFields): void;
  warn(event: LogEvent, fields?: LogFields): void;
  error(event: LogEvent, fields?: LogFields): void;
}

export type LogSink = (line: string) => void;

const SHORT_ID = /^[A-Za-z0-9._:@/-]{1,128}$/;
const REDACTED = '?';

function safeValue(value: unknown): string | number | boolean | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return SHORT_ID.test(value) ? value : REDACTED;
  return null;
}

/** The fields as they are written: every value checked, undefined ones left out. */
export function safeFields(fields: LogFields = {}): Record<string, string | number | boolean | null> {
  return Object.fromEntries(
    Object.entries(fields)
      .filter(([, value]) => value !== undefined)
      .map(([name, value]) => [name, safeValue(value)]),
  );
}

const STDOUT_SINK: LogSink = (line) => {
  process.stdout.write(`${line}\n`);
};

export function createLogger(sink: LogSink = STDOUT_SINK, now: () => Date = () => new Date()): Logger {
  const write = (level: LogLevel, event: LogEvent, fields?: LogFields): void => {
    sink(JSON.stringify({ at: now().toISOString(), level, event, ...safeFields(fields) }));
  };
  return Object.freeze({
    info: (event: LogEvent, fields?: LogFields) => write('info', event, fields),
    warn: (event: LogEvent, fields?: LogFields) => write('warn', event, fields),
    error: (event: LogEvent, fields?: LogFields) => write('error', event, fields),
  });
}

/** The name of an error's class, for a log line: never its message or its stack. */
export function errorKindOf(error: unknown): string {
  if (error instanceof Error) return SHORT_ID.test(error.name) ? error.name : 'Error';
  return typeof error;
}
