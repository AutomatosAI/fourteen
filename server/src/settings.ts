// The server's settings, read once at start and checked with zod. A setting that is empty or only
// spaces counts as missing. A problem is reported by the setting's name and a fixed reason, never
// by zod's own message (some of those repeat the value they refused) and never with the value.
//
// Required: the database, the Clerk secret key, Automatos's address, the server key and the
// retention days sent with each consent (POST /v1/consent records consent in Automatos, and every
// other route waits on it), the invite link's base address, and the three coaches' agents (their
// public ids in Automatos).
// Optional, each checked when it is set:
// - PORT (default 8080) and CLERK_AUTHORIZED_PARTIES (no azp check without it);
// - CLERK_WEBHOOK_SECRET: for Clerk's user.deleted webhook, which arrives with its story;
// - CHAT_TURNS_PER_DAY: a person's coach turns in any 24 hours (default 60);
// - EXPO_PUSH_URL (default Expo's own, https only) and EXPO_ACCESS_TOKEN (a secret, sent as the
//   bearer to Expo when set);
// - REPORTS_WEBHOOK_URL (a secret, https only): where a new report is announced; REPORTS_PER_HOUR
//   (default 10) and REPORT_RETENTION_DAYS (default 90);
// - COACH_PHOTOS: "on" lets a picture go to Chef with a private turn and to the coaches with a group
//   post that mentions one (photos/coach-picture.ts); off when not set;
// - ANDROID_CERT_SHA256: the Android app's signing certificates (the EAS upload key's and Google
//   Play's app signing key's), served in /.well-known/assetlinks.json; not set, that file lists none;
// - AUTOMATOS_AGENT_PHYSIO_ID and AUTOMATOS_AGENT_SLEEP_ID: the two optional coaches' agents, checked
//   as the three are; a coach whose setting is not set is one the server does not have
//   (chat/coaches.ts);
// - OFFER_APP_NAME, OFFER_APP_IOS_URL and OFFER_APP_ANDROID_URL: the other app the offer card names
//   (offer.ts): its addresses only on apps.apple.com and play.google.com;
// - WGER_BASE_URL: where the pictures of the moves are fetched from (moves/wger.ts; default wger's
//   own, https only, a name and never a number);
// - CATALOGUE_URL: Fourteen's own copy of wger's catalogue, where a food's values are read for a
//   recipe's figure (catalogue/client.ts; the same rules as WGER_BASE_URL). Not set: every figure is
//   null and nothing is called.

import { z } from 'zod';

import {
  AGENT_PUBLIC_ID,
  MAX_CERT_FINGERPRINTS,
  CLERK_SECRET_KEY_SHAPE,
  DEFAULT_PORT,
  MAX_AUTHORIZED_PARTIES,
  MAX_PORT,
  MAX_RETENTION_DAYS,
  SERVER_KEY_PREFIX,
  VISIBLE_ASCII,
  WEBHOOK_SECRET_SHAPE,
  WHOLE_NUMBER,
} from './setting-shapes.js';
import {
  certFingerprintList,
  httpsAddress,
  httpsSecretAddress,
  originList,
  postgresAddress,
} from './setting-addresses.js';
import { isBareAddress } from './moves/addresses.js';
import { DEFAULT_WGER_BASE_URL } from './moves/wger.js';
import { OFFER_RULES, offerOf, type Offer } from './offer.js';

export { DEFAULT_PORT, MAX_AUTHORIZED_PARTIES } from './setting-shapes.js';

export const REQUIRED_SETTINGS = [
  'DATABASE_URL',
  'CLERK_SECRET_KEY',
  'AUTOMATOS_API_URL',
  'AUTOMATOS_SERVER_KEY',
  'AUTOMATOS_RETENTION_DAYS',
  'INVITE_LINK_BASE_URL',
] as const;
export const AGENT_SETTINGS = ['AUTOMATOS_AGENT_AUTO_ID', 'AUTOMATOS_AGENT_TRAINER_ID', 'AUTOMATOS_AGENT_CHEF_ID'] as const;
/** The optional coaches' agents (PRD-003 US-304): not set, the server does not have that coach. */
export const OPTIONAL_AGENT_SETTINGS = ['AUTOMATOS_AGENT_PHYSIO_ID', 'AUTOMATOS_AGENT_SLEEP_ID'] as const;
/** The other app the offer card names (PRD-003 US-306, offer.ts). */
export const OFFER_SETTINGS = ['OFFER_APP_NAME', 'OFFER_APP_IOS_URL', 'OFFER_APP_ANDROID_URL'] as const;
export const OPTIONAL_SETTINGS = [
  'PORT',
  'CLERK_AUTHORIZED_PARTIES',
  'CLERK_WEBHOOK_SECRET',
  'CHAT_TURNS_PER_DAY',
  'EXPO_PUSH_URL',
  'EXPO_ACCESS_TOKEN',
  'REPORTS_WEBHOOK_URL',
  'REPORTS_PER_HOUR',
  'REPORT_RETENTION_DAYS',
  'COACH_PHOTOS',
  'ANDROID_CERT_SHA256',
  'WGER_BASE_URL',
  'CATALOGUE_URL',
] as const;
/** Expo's push service, when EXPO_PUSH_URL is not set: its send and receipt routes hang off it. */
export const DEFAULT_EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push';
/** A person's reports in any hour when REPORTS_PER_HOUR is not set. */
export const DEFAULT_REPORTS_PER_HOUR = 10;
/** Days a report is kept when REPORT_RETENTION_DAYS is not set. */
export const DEFAULT_REPORT_RETENTION_DAYS = 90;
const MAX_REPORTS_PER_HOUR = 1000;
const MAX_REPORT_RETENTION_DAYS = 3650;
/** An Expo access token: visible characters, far shorter than this. */
const EXPO_TOKEN_MAX_CHARS = 512;
/** A person's coach turns in any 24 hours when CHAT_TURNS_PER_DAY is not set (FR-17). */
export const DEFAULT_CHAT_TURNS_PER_DAY = 60;
const MAX_CHAT_TURNS_PER_DAY = 10_000;
export type SettingName =
  | (typeof REQUIRED_SETTINGS)[number]
  | (typeof AGENT_SETTINGS)[number]
  | (typeof OPTIONAL_SETTINGS)[number]
  | (typeof OPTIONAL_AGENT_SETTINGS)[number]
  | (typeof OFFER_SETTINGS)[number];

/** The coaches' agents' public ids; physio and sleep null while their setting is not set. */
export type AgentIds = Readonly<{ auto: string; trainer: string; chef: string; physio: string | null; sleep: string | null }>;

export type AutomatosSettings = Readonly<{
  apiUrl: string;
  serverKey: string;
  /** Sent as retention_days with each consent record. */
  retentionDays: number;
  /** The three coaches' agents. */
  agents: AgentIds;
}>;

export type Settings = Readonly<{
  databaseUrl: string;
  clerkSecretKey: string;
  /** Empty when CLERK_AUTHORIZED_PARTIES is not set: no azp check. */
  clerkAuthorizedParties: readonly string[];
  /** Null until the webhook's story sets it. */
  clerkWebhookSecret: string | null;
  automatos: AutomatosSettings;
  /** The https address an invite link starts with, no trailing slash: the link is `<base>/j/<code>`. */
  inviteLinkBase: string;
  port: number;
  /** A person's coach turns in any 24 hours. */
  chatTurnsPerDay: number;
  push: PushSettings;
  reports: ReportSettings;
  /** COACH_PHOTOS: pictures go to the coaches with a turn. Off unless set. */
  coachPhotos: boolean;
  /** The Android app's signing certificates' SHA-256 (ANDROID_CERT_SHA256), upper-case hex pairs
   * joined by colons; empty when not set. */
  androidCertFingerprints: readonly string[];
  /** The other app the offer card names, or null (offer.ts). */
  offer: Offer | null;
  /** Where the pictures of the moves are fetched from, no trailing slash (moves/wger.ts). */
  wgerBaseUrl: string;
  /** The food catalogue's https address, no trailing slash; null when not set (catalogue/client.ts). */
  catalogueUrl: string | null;
}>;

export type PushSettings = Readonly<{
  /** Expo's push service, no trailing slash. */
  url: string;
  /** Sent as the bearer to Expo when set. A secret: never logged. */
  accessToken: string | null;
}>;

export type ReportSettings = Readonly<{
  /** Where a new report is announced; null: only logged. A secret: never logged. */
  webhookUrl: string | null;
  perHour: number;
  retentionDays: number;
}>;

type Rule = Readonly<{ schema: z.ZodType<unknown>; reason: string }>;

const agentId: Rule = {
  schema: z
    .string()
    .regex(AGENT_PUBLIC_ID)
    .transform((value) => value.toLowerCase()),
  reason: "must be the agent's public id from Studio (a UUID), never its internal number",
};

const withoutTrailingSlash = (value: string): string => value.replace(/\/+$/, '');

/** An https address on a name, never a number, with no sign-in, query or fragment: wger's and the
 * catalogue's (both read through moves/transport.ts, which checks the name's addresses too). */
const publicName = httpsAddress.refine((value) => !isBareAddress(new URL(value).hostname)).transform(withoutTrailingSlash);

/** A whole number from 1 to `max`. */
function wholeUpTo(max: number, what: string): Rule {
  return {
    schema: z
      .string()
      .regex(WHOLE_NUMBER)
      .transform(Number)
      .refine((value) => value <= max),
    reason: `must be a whole number of ${what} from 1 to ${max}`,
  };
}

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
  AUTOMATOS_RETENTION_DAYS: {
    schema: z
      .string()
      .regex(WHOLE_NUMBER)
      .transform(Number)
      .refine((value) => value <= MAX_RETENTION_DAYS),
    reason: `must be a whole number of days from 1 to ${MAX_RETENTION_DAYS}`,
  },
  INVITE_LINK_BASE_URL: {
    schema: httpsAddress.transform(withoutTrailingSlash),
    reason: 'must be the https address invite links start with, with no sign-in, query or fragment',
  },
  CHAT_TURNS_PER_DAY: {
    schema: z
      .string()
      .regex(WHOLE_NUMBER)
      .transform(Number)
      .refine((value) => value <= MAX_CHAT_TURNS_PER_DAY),
    reason: `must be a whole number of turns from 1 to ${MAX_CHAT_TURNS_PER_DAY}`,
  },
  EXPO_PUSH_URL: {
    schema: httpsAddress.transform(withoutTrailingSlash),
    reason: "must be the push service's https address, with no sign-in, query or fragment",
  },
  EXPO_ACCESS_TOKEN: {
    schema: z.string().regex(VISIBLE_ASCII).max(EXPO_TOKEN_MAX_CHARS),
    reason: 'must be an Expo access token: visible characters with no spaces',
  },
  REPORTS_WEBHOOK_URL: {
    schema: httpsSecretAddress,
    reason: 'must be an https address with no sign-in or fragment',
  },
  REPORTS_PER_HOUR: wholeUpTo(MAX_REPORTS_PER_HOUR, 'reports'),
  REPORT_RETENTION_DAYS: wholeUpTo(MAX_REPORT_RETENTION_DAYS, 'days'),
  COACH_PHOTOS: {
    schema: z.enum(['on', 'off']).transform((value) => value === 'on'),
    reason: 'must be on or off',
  },
  ANDROID_CERT_SHA256: {
    schema: certFingerprintList,
    reason: `must be 1 to ${MAX_CERT_FINGERPRINTS} SHA-256 certificate fingerprints (32 bytes as hex pairs joined by colons), separated by commas`,
  },
  WGER_BASE_URL: {
    schema: publicName,
    reason: "must be wger's https address: a name, with no sign-in, query or fragment",
  },
  CATALOGUE_URL: {
    schema: publicName,
    reason: "must be the catalogue's https address: a name, with no sign-in, query or fragment",
  },
  AUTOMATOS_AGENT_AUTO_ID: agentId,
  AUTOMATOS_AGENT_TRAINER_ID: agentId,
  AUTOMATOS_AGENT_CHEF_ID: agentId,
  AUTOMATOS_AGENT_PHYSIO_ID: agentId,
  AUTOMATOS_AGENT_SLEEP_ID: agentId,
  ...OFFER_RULES,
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

type Check = Readonly<{ problem: string | null; value?: unknown }>;

function checkOne(env: Env, name: SettingName, required: boolean): Check {
  const raw = present(env, name);
  if (raw === undefined) return { problem: required ? `${name} is not set` : null };
  const parsed = RULES[name].schema.safeParse(raw);
  return parsed.success ? { problem: null, value: parsed.data } : { problem: `${name} ${RULES[name].reason}` };
}

/** Every setting checked; the values when all are good, else one line per problem. */
export function readSettings(env: Env): Loaded<Values> {
  const names: ReadonlyArray<readonly [SettingName, boolean]> = [
    ...REQUIRED_SETTINGS.map((name) => [name, true] as const),
    ...AGENT_SETTINGS.map((name) => [name, true] as const),
    ...OPTIONAL_SETTINGS.map((name) => [name, false] as const),
    ...OPTIONAL_AGENT_SETTINGS.map((name) => [name, false] as const),
    ...OFFER_SETTINGS.map((name) => [name, false] as const),
  ];
  const checks = names.map(([name, required]) => [name, checkOne(env, name, required)] as const);
  const problems = checks.flatMap(([, check]) => (check.problem === null ? [] : [check.problem]));
  if (problems.length > 0) return { ok: false, problems };
  const values = Object.fromEntries(
    checks.filter(([, check]) => check.value !== undefined).map(([name, check]) => [name, check.value]),
  ) as Values;
  return { ok: true, value: values };
}

/** A checked value as text. Every rule above yields a string except the numbers and the lists. */
function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function agentsOf(v: Values): AgentIds {
  return Object.freeze({
    auto: text(v.AUTOMATOS_AGENT_AUTO_ID),
    trainer: text(v.AUTOMATOS_AGENT_TRAINER_ID),
    chef: text(v.AUTOMATOS_AGENT_CHEF_ID),
    physio: v.AUTOMATOS_AGENT_PHYSIO_ID === undefined ? null : text(v.AUTOMATOS_AGENT_PHYSIO_ID),
    sleep: v.AUTOMATOS_AGENT_SLEEP_ID === undefined ? null : text(v.AUTOMATOS_AGENT_SLEEP_ID),
  });
}

function automatosOf(v: Values): AutomatosSettings {
  return Object.freeze({
    apiUrl: text(v.AUTOMATOS_API_URL),
    serverKey: text(v.AUTOMATOS_SERVER_KEY),
    retentionDays: Number(v.AUTOMATOS_RETENTION_DAYS),
    agents: agentsOf(v),
  });
}

function listOf(value: unknown): readonly string[] {
  return Object.freeze(Array.isArray(value) ? value.map(String) : []);
}

const numberOr = (value: unknown, fallback: number): number => (typeof value === 'number' ? value : fallback);

function pushOf(v: Values): PushSettings {
  return Object.freeze({
    url: v.EXPO_PUSH_URL === undefined ? DEFAULT_EXPO_PUSH_URL : text(v.EXPO_PUSH_URL),
    accessToken: v.EXPO_ACCESS_TOKEN === undefined ? null : text(v.EXPO_ACCESS_TOKEN),
  });
}

function reportsOf(v: Values): ReportSettings {
  return Object.freeze({
    webhookUrl: v.REPORTS_WEBHOOK_URL === undefined ? null : text(v.REPORTS_WEBHOOK_URL),
    perHour: numberOr(v.REPORTS_PER_HOUR, DEFAULT_REPORTS_PER_HOUR),
    retentionDays: numberOr(v.REPORT_RETENTION_DAYS, DEFAULT_REPORT_RETENTION_DAYS),
  });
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
      clerkAuthorizedParties: listOf(v.CLERK_AUTHORIZED_PARTIES),
      clerkWebhookSecret: v.CLERK_WEBHOOK_SECRET === undefined ? null : text(v.CLERK_WEBHOOK_SECRET),
      automatos: automatosOf(v),
      inviteLinkBase: text(v.INVITE_LINK_BASE_URL),
      port: typeof v.PORT === 'number' ? v.PORT : DEFAULT_PORT,
      chatTurnsPerDay: typeof v.CHAT_TURNS_PER_DAY === 'number' ? v.CHAT_TURNS_PER_DAY : DEFAULT_CHAT_TURNS_PER_DAY,
      push: pushOf(v),
      reports: reportsOf(v),
      coachPhotos: v.COACH_PHOTOS === true,
      androidCertFingerprints: listOf(v.ANDROID_CERT_SHA256),
      offer: offerOf({ name: v.OFFER_APP_NAME, iosUrl: v.OFFER_APP_IOS_URL, androidUrl: v.OFFER_APP_ANDROID_URL }),
      wgerBaseUrl: v.WGER_BASE_URL === undefined ? DEFAULT_WGER_BASE_URL : text(v.WGER_BASE_URL),
      catalogueUrl: v.CATALOGUE_URL === undefined ? null : text(v.CATALOGUE_URL),
    }),
  };
}
