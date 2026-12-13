// The server's settings, read once at start and checked with zod. A setting that is empty or only
// spaces counts as missing. A problem is reported by the setting's name and a fixed reason, never
// by zod's own message (some of those repeat the value they refused) and never with the value.
//
// Required now: DATABASE_URL and CLERK_SECRET_KEY, the two this wave uses.
// Optional now, each checked when it is set:
// - PORT (default 8080) and CLERK_AUTHORIZED_PARTIES (no azp check without it);
// - CLERK_WEBHOOK_SECRET: for Clerk's user.deleted webhook, which arrives with its story;
// - the Automatos group (AUTOMATOS_API_URL, AUTOMATOS_SERVER_KEY and the three agents' public
//   ids). Nothing calls Automatos yet. The group is all or nothing: setting one and not the others
//   is a mistake, named at start. The first route that calls Automatos makes the group required.

import { z } from 'zod';

import {
  AGENT_PUBLIC_ID,
  CLERK_SECRET_KEY_SHAPE,
  DEFAULT_PORT,
  MAX_AUTHORIZED_PARTIES,
  MAX_PORT,
  SERVER_KEY_PREFIX,
  VISIBLE_ASCII,
  WEBHOOK_SECRET_SHAPE,
  WHOLE_NUMBER,
} from './setting-shapes.js';
import { httpsAddress, originList, postgresAddress } from './setting-addresses.js';

export { DEFAULT_PORT, MAX_AUTHORIZED_PARTIES } from './setting-shapes.js';

export const REQUIRED_SETTINGS = ['DATABASE_URL', 'CLERK_SECRET_KEY'] as const;
export const AUTOMATOS_SETTINGS = [
  'AUTOMATOS_API_URL',
  'AUTOMATOS_SERVER_KEY',
  'AUTOMATOS_AGENT_AUTO_ID',
  'AUTOMATOS_AGENT_TRAINER_ID',
  'AUTOMATOS_AGENT_CHEF_ID',
] as const;
export const OPTIONAL_SETTINGS = ['PORT', 'CLERK_AUTHORIZED_PARTIES', 'CLERK_WEBHOOK_SECRET'] as const;
export type SettingName =
  | (typeof REQUIRED_SETTINGS)[number]
  | (typeof AUTOMATOS_SETTINGS)[number]
  | (typeof OPTIONAL_SETTINGS)[number];

export type AutomatosSettings = Readonly<{
  apiUrl: string;
  serverKey: string;
  agents: Readonly<{ auto: string; trainer: string; chef: string }>;
}>;

export type Settings = Readonly<{
  databaseUrl: string;
  clerkSecretKey: string;
  /** Empty when CLERK_AUTHORIZED_PARTIES is not set: no azp check. */
  clerkAuthorizedParties: readonly string[];
  /** Null until the webhook's story sets it. */
  clerkWebhookSecret: string | null;
  /** Null until the first story that calls Automatos. */
  automatos: AutomatosSettings | null;
  port: number;
}>;

type Rule = Readonly<{ schema: z.ZodType<unknown>; reason: string }>;

const agentId: Rule = {
  schema: z
    .string()
    .regex(AGENT_PUBLIC_ID)
    .transform((value) => value.toLowerCase()),
  reason: "must be the agent's public id from Studio (a UUID), never its internal number",
};

const RULES: Readonly<Record<SettingName, Rule>> = {
  DATABASE_URL: { schema: postgresAddress, reason: 'must be a postgres:// address' },
  CLERK_SECRET_KEY: {
    schema: z.string().regex(CLERK_SECRET_KEY_SHAPE),
    reason: "must be the secret key of the product's Clerk application (sk_live_... or sk_test_...)",
  },
  CLERK_AUTHORIZED_PARTIES: {
    schema: originList,
    reason: `must be up to ${MAX_AUTHORIZED_PARTIES} origins such as https://app.example, separated by commas`,
  },
  CLERK_WEBHOOK_SECRET: {
    schema: z.string().regex(WEBHOOK_SECRET_SHAPE),
    reason: "must be the signing secret of the Clerk application's webhook endpoint (whsec_...)",
  },
  PORT: {
    schema: z
      .string()
      .regex(WHOLE_NUMBER)
      .transform(Number)
      .refine((value) => value <= MAX_PORT),
    reason: `must be a port number from 1 to ${MAX_PORT}`,
  },
  AUTOMATOS_API_URL: {
    schema: httpsAddress,
    reason: "must be the Automatos API's https address, with no sign-in, query or fragment",
  },
  AUTOMATOS_SERVER_KEY: {
    schema: z.string().regex(VISIBLE_ASCII).startsWith(SERVER_KEY_PREFIX),
    reason: `must be an Automatos server key (${SERVER_KEY_PREFIX}...)`,
  },
  AUTOMATOS_AGENT_AUTO_ID: agentId,
  AUTOMATOS_AGENT_TRAINER_ID: agentId,
  AUTOMATOS_AGENT_CHEF_ID: agentId,
};

export type Loaded<T> =
  | Readonly<{ ok: true; value: T }>
  | Readonly<{ ok: false; problems: readonly string[] }>;

type Env = Readonly<Record<string, string | undefined>>;
type Values = Readonly<Partial<Record<SettingName, unknown>>>;

function present(env: Env, name: SettingName): string | undefined {
  const value = env[name]?.trim();
  return value === undefined || value === '' ? undefined : value;
}

/** True when at least one Automatos setting is set: then all of them must be. */
function automatosWanted(env: Env): boolean {
  return AUTOMATOS_SETTINGS.some((name) => present(env, name) !== undefined);
}

type Check = Readonly<{ problem: string | null; value?: unknown }>;

function checkOne(env: Env, name: SettingName, required: boolean): Check {
  const raw = present(env, name);
  if (raw === undefined) return { problem: required ? `${name} is not set` : null };
  const parsed = RULES[name].schema.safeParse(raw);
  return parsed.success ? { problem: null, value: parsed.data } : { problem: `${name} ${RULES[name].reason}` };
}

/** Every setting checked; the values when all are good, else one line per problem. */
export function readSettings(env: Env): Loaded<Values> {
  const wantAutomatos = automatosWanted(env);
  const names: ReadonlyArray<readonly [SettingName, boolean]> = [
    ...REQUIRED_SETTINGS.map((name) => [name, true] as const),
    ...AUTOMATOS_SETTINGS.map((name) => [name, wantAutomatos] as const),
    ...OPTIONAL_SETTINGS.map((name) => [name, false] as const),
  ];
  const checks = names.map(([name, required]) => [name, checkOne(env, name, required)] as const);
  const problems = checks.flatMap(([, check]) => (check.problem === null ? [] : [check.problem]));
  if (problems.length > 0) return { ok: false, problems };
  const values = Object.fromEntries(
    checks.filter(([, check]) => check.value !== undefined).map(([name, check]) => [name, check.value]),
  ) as Values;
  return { ok: true, value: values };
}

/** A checked value as text. Every rule above yields a string except PORT and the parties. */
function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function automatosOf(v: Values): AutomatosSettings | null {
  if (v.AUTOMATOS_API_URL === undefined) return null;
  return Object.freeze({
    apiUrl: text(v.AUTOMATOS_API_URL),
    serverKey: text(v.AUTOMATOS_SERVER_KEY),
    agents: Object.freeze({
      auto: text(v.AUTOMATOS_AGENT_AUTO_ID),
      trainer: text(v.AUTOMATOS_AGENT_TRAINER_ID),
      chef: text(v.AUTOMATOS_AGENT_CHEF_ID),
    }),
  });
}

function partiesOf(value: unknown): readonly string[] {
  return Object.freeze(Array.isArray(value) ? value.map(String) : []);
}

/** DATABASE_URL alone, for `npm run migrate`, which needs nothing else. */
export function loadDatabaseUrl(env: Env): Loaded<string> {
  const check = checkOne(env, 'DATABASE_URL', true);
  return check.problem === null ? { ok: true, value: text(check.value) } : { ok: false, problems: [check.problem] };
}

/** Every setting the server reads, typed. */
export function loadSettings(env: Env): Loaded<Settings> {
  const read = readSettings(env);
  if (!read.ok) return read;
  const v = read.value;
  return {
    ok: true,
    value: Object.freeze({
      databaseUrl: text(v.DATABASE_URL),
      clerkSecretKey: text(v.CLERK_SECRET_KEY),
      clerkAuthorizedParties: partiesOf(v.CLERK_AUTHORIZED_PARTIES),
      clerkWebhookSecret: v.CLERK_WEBHOOK_SECRET === undefined ? null : text(v.CLERK_WEBHOOK_SECRET),
      automatos: automatosOf(v),
      port: typeof v.PORT === 'number' ? v.PORT : DEFAULT_PORT,
    }),
  };
}
