// The settings check at start: a missing or wrong setting is named with a fixed reason, never its
// value; empty or only spaces counts as missing; Automatos's address, key and retention and the
// invite link's base are required; the three agents' ids are all or nothing.

import { describe, expect, it } from 'vitest';

import {
  AGENT_SETTINGS,
  DEFAULT_PORT,
  loadDatabaseUrl,
  loadSettings,
  MAX_AUTHORIZED_PARTIES,
  REQUIRED_SETTINGS,
} from '../settings.js';
import { TEST_CLERK_KEY, TEST_SERVER_KEY, TEST_WEBHOOK_SECRET } from './support/harness.js';

const DATABASE_URL = 'postgres://fourteen:pw@db.internal:5432/fourteen';
const BASE = {
  DATABASE_URL,
  CLERK_SECRET_KEY: TEST_CLERK_KEY,
  AUTOMATOS_API_URL: 'https://api.automatos.test',
  AUTOMATOS_SERVER_KEY: TEST_SERVER_KEY,
  AUTOMATOS_RETENTION_DAYS: '400',
  INVITE_LINK_BASE_URL: 'https://fourteen.test/',
};
const AGENTS = {
  AUTOMATOS_AGENT_AUTO_ID: '5B0C9A3E-1F2D-4C6B-9E8A-7D6C5B4A3F21',
  AUTOMATOS_AGENT_TRAINER_ID: '6c1d0b4f-2e3a-4d7c-8f9b-8e7d6c5b4a32',
  AUTOMATOS_AGENT_CHEF_ID: '7d2e1c5a-3f4b-4e8d-9a0c-9f8e7d6c5b43',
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
        automatos: { apiUrl: 'https://api.automatos.test', serverKey: TEST_SERVER_KEY, retentionDays: 400, agents: null },
        inviteLinkBase: 'https://fourteen.test',
        port: DEFAULT_PORT,
      },
    });
  });

  it('reads every setting when all are set', () => {
    const loaded = loadSettings({
      ...BASE,
      ...AGENTS,
      PORT: '3000',
      CLERK_AUTHORIZED_PARTIES: ' https://app.fourteen.test , ,http://localhost:8081 ',
      CLERK_WEBHOOK_SECRET: TEST_WEBHOOK_SECRET,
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
        agents: {
          auto: '5b0c9a3e-1f2d-4c6b-9e8a-7d6c5b4a3f21',
          trainer: AGENTS.AUTOMATOS_AGENT_TRAINER_ID,
          chef: AGENTS.AUTOMATOS_AGENT_CHEF_ID,
        },
      },
      inviteLinkBase: 'https://fourteen.test',
      port: 3000,
    });
  });

  it.each(REQUIRED_SETTINGS)('names %s when it is missing, empty or only spaces', (name) => {
    for (const value of [undefined, '', '   ']) {
      expect(problemsOf({ ...BASE, [name]: value })).toEqual([`${name} is not set`]);
    }
  });

  it('names every problem at once', () => {
    expect(problemsOf({})).toEqual(REQUIRED_SETTINGS.map((name) => `${name} is not set`));
  });

  it('needs all three agents once any of them is set', () => {
    const problems = problemsOf({ ...BASE, AUTOMATOS_AGENT_AUTO_ID: AGENTS.AUTOMATOS_AGENT_AUTO_ID });
    expect(problems).toEqual(AGENT_SETTINGS.filter((name) => name !== 'AUTOMATOS_AGENT_AUTO_ID').map((name) => `${name} is not set`));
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
  ];

  it.each(BAD)('refuses a wrong %s by its name and never repeats the value', (name, value) => {
    const problems = problemsOf({ ...BASE, ...AGENTS, [name]: value });
    expect(problems).toHaveLength(1);
    expect(problems[0]?.startsWith(`${name} `)).toBe(true);
    expect(problems.join(' ')).not.toContain('MARK');
    expect(problems.join(' ')).not.toContain('pw@');
  });
});

describe('loadDatabaseUrl', () => {
  it('reads DATABASE_URL alone, for npm run migrate', () => {
    expect(loadDatabaseUrl({ DATABASE_URL })).toEqual({ ok: true, value: DATABASE_URL });
    expect(loadDatabaseUrl({})).toEqual({ ok: false, problems: ['DATABASE_URL is not set'] });
  });
});
