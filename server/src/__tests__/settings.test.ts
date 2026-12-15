// The settings check at start: a missing or wrong setting is named with a fixed reason, never its
// value; empty or only spaces counts as missing; Automatos's address, key and retention and the
// invite link's base and the three coaches' agents are required; CHAT_TURNS_PER_DAY is optional.

import { describe, expect, it } from 'vitest';

import {
  AGENT_SETTINGS,
  DEFAULT_CHAT_TURNS_PER_DAY,
  DEFAULT_EXPO_PUSH_URL,
  DEFAULT_PORT,
  DEFAULT_REPORT_RETENTION_DAYS,
  DEFAULT_REPORTS_PER_HOUR,
  loadDatabaseUrl,
  loadSettings,
  MAX_AUTHORIZED_PARTIES,
  REQUIRED_SETTINGS,
} from '../settings.js';
import { TEST_CLERK_KEY, TEST_SERVER_KEY, TEST_WEBHOOK_SECRET } from './support/harness.js';

const EXPO_TOKEN = ['expo', 'test', 'token'].join('-');
/** A certificate's SHA-256 as Google shows it: 32 bytes as upper-case hex pairs joined by colons. */
const printOf = (byte: string): string => Array.from({ length: 32 }, () => byte).join(':');
const PRINT_A = printOf('AB');
const PRINT_B = printOf('C0');
const DATABASE_URL = 'postgres://fourteen:pw@db.internal:5432/fourteen';
const AGENTS = {
  AUTOMATOS_AGENT_AUTO_ID: '5B0C9A3E-1F2D-4C6B-9E8A-7D6C5B4A3F21',
  AUTOMATOS_AGENT_TRAINER_ID: '6c1d0b4f-2e3a-4d7c-8f9b-8e7d6c5b4a32',
  AUTOMATOS_AGENT_CHEF_ID: '7d2e1c5a-3f4b-4e8d-9a0c-9f8e7d6c5b43',
};
const BASE = {
  DATABASE_URL,
  CLERK_SECRET_KEY: TEST_CLERK_KEY,
  AUTOMATOS_API_URL: 'https://api.automatos.test',
  AUTOMATOS_SERVER_KEY: TEST_SERVER_KEY,
  AUTOMATOS_RETENTION_DAYS: '400',
  INVITE_LINK_BASE_URL: 'https://fourteen.test/',
  ...AGENTS,
};
const AGENT_IDS = {
  auto: '5b0c9a3e-1f2d-4c6b-9e8a-7d6c5b4a3f21',
  trainer: AGENTS.AUTOMATOS_AGENT_TRAINER_ID,
  chef: AGENTS.AUTOMATOS_AGENT_CHEF_ID,
};

function problemsOf(env: Record<string, string | undefined>): readonly string[] {
  const loaded = loadSettings(env);
  return loaded.ok ? [] : loaded.problems;
}

describe('loadSettings', () => {
  it('starts with the required settings, and the defaults for the rest', () => {
    expect(loadSettings(BASE)).toEqual({
      ok: true,
      value: {
        databaseUrl: DATABASE_URL,
        clerkSecretKey: TEST_CLERK_KEY,
        clerkAuthorizedParties: [],
        clerkWebhookSecret: null,
        automatos: { apiUrl: 'https://api.automatos.test', serverKey: TEST_SERVER_KEY, retentionDays: 400, agents: AGENT_IDS },
        inviteLinkBase: 'https://fourteen.test',
        port: DEFAULT_PORT,
        chatTurnsPerDay: DEFAULT_CHAT_TURNS_PER_DAY,
        push: { url: DEFAULT_EXPO_PUSH_URL, accessToken: null },
        reports: { webhookUrl: null, perHour: DEFAULT_REPORTS_PER_HOUR, retentionDays: DEFAULT_REPORT_RETENTION_DAYS },
        coachPhotos: false,
        androidCertFingerprints: [],
      },
    });
  });

  it('reads every setting when all are set', () => {
    const loaded = loadSettings({
      ...BASE,
      PORT: '3000',
      CHAT_TURNS_PER_DAY: '25',
      CLERK_AUTHORIZED_PARTIES: ' https://app.fourteen.test , ,http://localhost:8081 ',
      CLERK_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET,
      EXPO_PUSH_URL: 'https://push.example.test/api/v2/push/',
      EXPO_ACCESS_TOKEN: EXPO_TOKEN,
      REPORTS_WEBHOOK_URL: 'https://hooks.example.test/reports?key=MARK',
      REPORTS_PER_HOUR: '3',
      REPORT_RETENTION_DAYS: '30',
      COACH_PHOTOS: 'on',
      ANDROID_CERT_SHA256: ` ${PRINT_A.toLowerCase()} , ,${PRINT_B.replaceAll(':', '')}`,
    });
    expect(loaded.ok && loaded.value).toEqual({
      databaseUrl: DATABASE_URL,
      clerkSecretKey: TEST_CLERK_KEY,
      clerkAuthorizedParties: ['https://app.fourteen.test', 'http://localhost:8081'],
      clerkWebhookSecret: TEST_WEBHOOK_SECRET,
      automatos: {
        apiUrl: 'https://api.automatos.test',
        serverKey: TEST_SERVER_KEY,
        retentionDays: 400,
        agents: AGENT_IDS,
      },
      inviteLinkBase: 'https://fourteen.test',
      port: 3000,
      chatTurnsPerDay: 25,
      push: { url: 'https://push.example.test/api/v2/push', accessToken: EXPO_TOKEN },
      reports: { webhookUrl: 'https://hooks.example.test/reports?key=MARK', perHour: 3, retentionDays: 30 },
      coachPhotos: true,
      androidCertFingerprints: [PRINT_A, PRINT_B],
    });
  });

  it.each([...REQUIRED_SETTINGS, ...AGENT_SETTINGS])('names %s when it is missing, empty or only spaces', (name) => {
    for (const value of [undefined, '', '   ']) {
      expect(problemsOf({ ...BASE, [name]: value })).toEqual([`${name} is not set`]);
    }
  });

  it('names every problem at once', () => {
    expect(problemsOf({})).toEqual([...REQUIRED_SETTINGS, ...AGENT_SETTINGS].map((name) => `${name} is not set`));
  });

  const BAD: ReadonlyArray<[string, string]> = [
    ['DATABASE_URL', 'mysql://MARK-VALUE'],
    ['DATABASE_URL', 'MARK-VALUE'],
    ['CLERK_SECRET_KEY', 'MARK-VALUE-not-a-key'],
    ['CLERK_SECRET_KEY', ['pk', 'test', 'MARK'].join('_')],
    ['CLERK_WEBHOOK_SECRET', 'MARK-VALUE'],
    ['CLERK_AUTHORIZED_PARTIES', 'https://MARK-VALUE.test/path'],
    ['CLERK_AUTHORIZED_PARTIES', 'ftp://MARK-VALUE.test'],
    ['CLERK_AUTHORIZED_PARTIES', ' , '],
    ['CLERK_AUTHORIZED_PARTIES', Array.from({ length: MAX_AUTHORIZED_PARTIES + 1 }, (_, i) => `https://a${i}.test`).join(',')],
    ['PORT', '0'],
    ['PORT', '65536'],
    ['PORT', 'MARK'],
    ['AUTOMATOS_API_URL', 'http://MARK-VALUE.test'],
    ['AUTOMATOS_API_URL', 'https://user:pw@api.automatos.test'],
    ['AUTOMATOS_API_URL', 'https://api.automatos.test/?q=MARK-VALUE'],
    ['AUTOMATOS_SERVER_KEY', ['ak', 'pub', 'MARK-VALUE'].join('_')],
    ['AUTOMATOS_RETENTION_DAYS', '0'],
    ['AUTOMATOS_RETENTION_DAYS', '3651'],
    ['AUTOMATOS_RETENTION_DAYS', 'MARK'],
    ['INVITE_LINK_BASE_URL', 'http://MARK-VALUE.test'],
    ['INVITE_LINK_BASE_URL', 'https://fourteen.test/?q=MARK-VALUE'],
    ['AUTOMATOS_AGENT_AUTO_ID', '42'],
    ['AUTOMATOS_AGENT_TRAINER_ID', 'MARK-VALUE'],
    ['AUTOMATOS_AGENT_CHEF_ID', '5b0c9a3e-1f2d-4c6b-9e8a-MARKVALUE'],
    ['CHAT_TURNS_PER_DAY', '0'],
    ['CHAT_TURNS_PER_DAY', '10001'],
    ['CHAT_TURNS_PER_DAY', 'MARK'],
    ['EXPO_PUSH_URL', 'http://MARK-VALUE.test/push'],
    ['EXPO_PUSH_URL', 'https://user:MARK@push.test'],
    ['EXPO_ACCESS_TOKEN', 'MARK VALUE'],
    ['REPORTS_WEBHOOK_URL', 'http://hooks.test/MARK-VALUE'],
    ['REPORTS_WEBHOOK_URL', 'https://user:MARK@hooks.test'],
    ['REPORTS_PER_HOUR', '0'],
    ['REPORTS_PER_HOUR', '1001'],
    ['REPORT_RETENTION_DAYS', '0'],
    ['REPORT_RETENTION_DAYS', '3651'],
    ['COACH_PHOTOS', 'MARK'],
    ['ANDROID_CERT_SHA256', 'MARK-VALUE'],
    ['ANDROID_CERT_SHA256', ' , '],
    ['ANDROID_CERT_SHA256', `${PRINT_A}:MA`],
    ['ANDROID_CERT_SHA256', PRINT_A.slice(3)],
    ['ANDROID_CERT_SHA256', `${PRINT_A},MARK`],
    ['ANDROID_CERT_SHA256', ['01', '02', '03', '04', '05'].map(printOf).join(',')],
  ];

  it.each(BAD)('refuses a wrong %s by its name and never repeats the value', (name, value) => {
    const problems = problemsOf({ ...BASE, [name]: value });
    expect(problems).toHaveLength(1);
    expect(problems[0]?.startsWith(`${name} `)).toBe(true);
    expect(problems.join(' ')).not.toContain('MARK');
    expect(problems.join(' ')).not.toContain('pw@');
  });
});

describe('ANDROID_CERT_SHA256', () => {
  it('keeps a repeated certificate once, and takes four', () => {
    const four = ['01', '02', '03', '04'].map(printOf);
    const loaded = loadSettings({ ...BASE, ANDROID_CERT_SHA256: [PRINT_A, PRINT_A.toLowerCase(), ...four.slice(1)].join(',') });
    expect(loaded.ok && loaded.value.androidCertFingerprints).toEqual([PRINT_A, ...four.slice(1)]);
    const all = loadSettings({ ...BASE, ANDROID_CERT_SHA256: four.join(',') });
    expect(all.ok && all.value.androidCertFingerprints).toEqual(four);
  });
});

describe('loadDatabaseUrl', () => {
  it('reads DATABASE_URL alone, for npm run migrate', () => {
    expect(loadDatabaseUrl({ DATABASE_URL })).toEqual({ ok: true, value: DATABASE_URL });
    expect(loadDatabaseUrl({})).toEqual({ ok: false, problems: ['DATABASE_URL is not set'] });
  });
});
