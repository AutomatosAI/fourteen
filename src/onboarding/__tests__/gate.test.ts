// The onboarding gate (US-102, US-104): consent, then the name, then start or join, then the five
// places; a person who has not agreed reaches no screen but consent, and the calls made before
// they agree are GET /v1/me and POST /v1/consent, nothing else.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { agree } from '../../consent/consent';
import { routes } from '../../navigation/routes';
import { gateMove, gateView, stepOf, type Step } from '../gate';
import { MeSchema, readMe, type Me } from '../me';
import { fakeServer, ME_NEW, ME_READY, refused } from './fake-server';

const ROOT = path.resolve(__dirname, '../../..');
const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8');

const me = (value: unknown): Me => MeSchema.parse(value);
const EVERY_PATH = [...new Set(Object.values(routes))];
const stay = (step: Step, where: string, pendingInvite: string | null = null) =>
  gateMove({ step, path: where, pendingInvite }).kind === 'stay';

describe('the step, from GET /v1/me', () => {
  it('consent first, then the name, then a group, then the targets, then ready', () => {
    expect(stepOf(me(ME_NEW))).toBe('consent');
    const agreed = { ...ME_NEW, consent: { agreed: true, version: '2027-01', current: '2027-01' } };
    expect(stepOf(me(agreed))).toBe('name');
    expect(stepOf(me({ ...agreed, displayName: 'Sam' }))).toBe('group');
    expect(stepOf(me({ ...ME_READY, targets: null }))).toBe('targets');
    expect(stepOf(me(ME_READY))).toBe('ready');
  });

  it('reads the targets, and refuses a number of sessions outside 1 to 7', () => {
    expect(me(ME_READY).targets).toEqual({ sessionsAWeek: 3, dry: true });
    for (const sessionsAWeek of [0, 8, 2.5]) {
      const odd = { ...ME_READY, targets: { sessionsAWeek, dry: true } };
      expect(MeSchema.safeParse(odd).success).toBe(false);
    }
    expect(MeSchema.safeParse({ ...ME_READY, targets: undefined }).success).toBe(false);
  });

  it('a name with no consent is still consent first', () => {
    expect(stepOf(me({ ...ME_READY, consent: { ...ME_NEW.consent } }))).toBe('consent');
  });

  it('reads no product id and refuses a role it does not know', () => {
    expect(me(ME_READY)).not.toHaveProperty('id');
    const odd = { ...ME_READY, group: { ...ME_READY.group, role: 'admin' } };
    expect(MeSchema.safeParse(odd).success).toBe(false);
  });
});

describe('before the person agrees (US-102)', () => {
  it('allows the consent screen and no other path the app has', () => {
    const allowed = EVERY_PATH.filter((where) => stay('consent', where));
    expect(allowed).toEqual([routes.consent]);
  });

  it('sends every other path to consent, a kept invite too', () => {
    for (const where of EVERY_PATH.filter((each) => each !== routes.consent)) {
      expect(gateMove({ step: 'consent', path: where, pendingInvite: 'K7M2QX' })).toEqual({
        kind: 'go',
        href: routes.consent,
      });
    }
  });

  it('makes only GET /v1/me and POST /v1/consent until it is true', async () => {
    const server = fakeServer({
      'GET /v1/me': { status: 200, body: ME_NEW },
      'POST /v1/consent': { status: 200, body: { agreed: true, version: '2027-01' } },
    });
    const person = await readMe(server.client);
    expect(stepOf(person)).toBe('consent');
    await agree(server.client);
    expect(server.calls()).toEqual(['GET /v1/me', 'POST /v1/consent']);
    expect(server.bodies()[1]).toEqual({ version: '2027-01' });
  });

  it('the gate and the consent screen call nothing but those two', () => {
    const files = [
      'src/onboarding/OnboardingGate.tsx',
      'src/onboarding/use-me.ts',
      'src/consent/ConsentScreen.tsx',
      'src/consent/consent.ts',
    ];
    for (const file of files) {
      const source = read(file);
      const used = [...source.matchAll(/\b(\w*[rR]outes)\.(\w+)/g)]
        .map((match) => `${match[1]}.${match[2]}`)
        .filter((name) => !name.startsWith('routes.') || name === 'routes.me');
      for (const name of used) {
        expect(['routes.me', 'onboardingRoutes.consent'], `${file}: ${name}`).toContain(name);
      }
    }
  });

  it('the gate draws gateView and nothing else: children only when it says show', () => {
    const gate = read('src/onboarding/OnboardingGate.tsx');
    expect(gate).toContain('const view = gateView({ me: me.data, failed: me.isError, path');
    expect(gate.match(/return children;/g)).toHaveLength(1);
    expect(gate).toMatch(/case 'show':\s*return children;/);
    expect(read('app/(app)/_layout.tsx')).toMatch(/<OnboardingGate>\s*<Stack/);
  });
});

describe('the name, then start or join', () => {
  it('the name step allows its own screen only', () => {
    expect(EVERY_PATH.filter((where) => stay('name', where))).toEqual([routes.yourName]);
  });

  it('a person in no group may choose, start or join, and nothing else', () => {
    expect(EVERY_PATH.filter((where) => stay('group', where)).sort()).toEqual(
      [routes.join, routes.startOrJoin, routes.startGroup].sort(),
    );
    expect(gateMove({ step: 'group', path: routes.home, pendingInvite: null })).toEqual({
      kind: 'go',
      href: routes.startOrJoin,
    });
  });

  it('offers a kept invite once the person can join, wherever they are', () => {
    for (const step of ['group', 'ready'] as const) {
      expect(gateMove({ step, path: routes.startOrJoin, pendingInvite: 'K7M2QX' })).toEqual({
        kind: 'go',
        href: routes.join,
      });
      expect(stay(step, routes.join, 'K7M2QX')).toBe(true);
    }
  });
});

describe('a person with a group and no targets yet', () => {
  it('may be on the targets step, the invite step of Start a group, or Join, and nothing else', () => {
    expect(EVERY_PATH.filter((where) => stay('targets', where)).sort()).toEqual(
      [routes.yourTargets, routes.startGroup, routes.join].sort(),
    );
    expect(gateMove({ step: 'targets', path: routes.today, pendingInvite: null })).toEqual({
      kind: 'go',
      href: routes.yourTargets,
    });
  });

  it('is offered a kept invite, and Join is never sent back to the targets', () => {
    expect(
      gateMove({ step: 'targets', path: routes.yourTargets, pendingInvite: 'K7M2QX' }),
    ).toEqual({ kind: 'go', href: routes.join });
    expect(stay('targets', routes.join, 'K7M2QX')).toBe(true);
  });

  it('once set, Your targets stays open, for Me', () => {
    expect(stay('ready', routes.yourTargets)).toBe(true);
  });
});

describe('a person who is set up', () => {
  it('sees the five places and every screen but the steps behind them', () => {
    for (const where of [routes.today, routes.group, routes.groupSettings, routes.settings]) {
      expect(stay('ready', where)).toBe(true);
    }
    for (const where of [routes.consent, routes.yourName, routes.startOrJoin]) {
      expect(gateMove({ step: 'ready', path: where, pendingInvite: null })).toEqual({
        kind: 'go',
        href: routes.home,
      });
    }
  });

  it('keeps the invite step of Start a group open once the group exists', () => {
    expect(stay('ready', routes.startGroup)).toBe(true);
  });
});

describe('a refusal of GET /v1/me', () => {
  it('is an error of its kind, never a step', async () => {
    const server = fakeServer({ 'GET /v1/me': refused(502, 'server_error') });
    await expect(readMe(server.client)).rejects.toMatchObject({ kind: 'server' });
  });
});

describe('what the gate draws (gateView)', () => {
  const agreed = { ...ME_NEW, consent: { agreed: true, version: '2027-01', current: '2027-01' } };
  const PEOPLE = {
    consent: me(ME_NEW),
    name: me(agreed),
    group: me({ ...agreed, displayName: 'Sam' }),
    targets: me({ ...ME_READY, targets: null }),
    ready: me(ME_READY),
  };
  const view = (
    person: Me | undefined,
    where: string,
    failed = false,
    pendingInvite: string | null = null,
  ) => gateView({ me: person, failed, path: where, pendingInvite });
  const shown = (person: Me) => EVERY_PATH.filter((where) => view(person, where).kind === 'show');

  it('with no answer from the server, never shows a screen, whatever the error flag', () => {
    for (const where of EVERY_PATH) {
      for (const pending of [null, 'K7M2QX']) {
        expect(view(undefined, where, false, pending)).toEqual({ kind: 'loading' });
        expect(view(undefined, where, true, pending)).toEqual({ kind: 'failed' });
      }
    }
  });

  it('with consent not agreed, shows only the consent screen, a failed refresh too', () => {
    for (const failed of [false, true]) {
      expect(
        EVERY_PATH.filter((where) => view(PEOPLE.consent, where, failed).kind === 'show'),
      ).toEqual([routes.consent]);
      expect(view(PEOPLE.consent, routes.today, failed, 'K7M2QX')).toEqual({
        kind: 'go',
        href: routes.consent,
      });
    }
  });

  it('then only the name step', () => {
    expect(shown(PEOPLE.name)).toEqual([routes.yourName]);
    expect(view(PEOPLE.name, routes.join, false, 'K7M2QX')).toEqual({
      kind: 'go',
      href: routes.yourName,
    });
  });

  it('then only choosing, starting and joining', () => {
    expect(shown(PEOPLE.group).sort()).toEqual(
      [routes.join, routes.startOrJoin, routes.startGroup].sort(),
    );
    expect(view(PEOPLE.group, routes.today)).toEqual({ kind: 'go', href: routes.startOrJoin });
  });

  it('then only the targets, the invite step and Join', () => {
    expect(shown(PEOPLE.targets).sort()).toEqual(
      [routes.join, routes.startGroup, routes.yourTargets].sort(),
    );
    expect(view(PEOPLE.targets, routes.today)).toEqual({ kind: 'go', href: routes.yourTargets });
  });

  it('then everything but the steps behind, and a kept invite is offered first', () => {
    const ready = shown(PEOPLE.ready);
    for (const where of [
      routes.today,
      routes.group,
      routes.groupSettings,
      routes.settings,
      routes.join,
    ]) {
      expect(ready).toContain(where);
    }
    for (const where of [routes.consent, routes.yourName, routes.startOrJoin]) {
      expect(ready).not.toContain(where);
    }
    expect(view(PEOPLE.ready, routes.today, false, 'K7M2QX')).toEqual({
      kind: 'go',
      href: routes.join,
    });
  });
});
