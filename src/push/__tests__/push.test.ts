// Push (US-116): where a tap goes, read from a push's `data` and the person's current group; the
// EAS project id read from the app's config, never a literal; and the notification settings round
// trip (GET and PUT /v1/me/notifications), quiet hours moving round the clock.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { APP_IDENTITY } from '../../release/__tests__/settings/identity';
import { readNotifications, saveNotifications } from '../api';
import { projectIdOf } from '../project-id';
import { clockOf, minutesOf, moved, quietOn } from '../quiet-hours';
import { isExpoPushToken, NotificationsSchema, PUSH_KINDS } from '../schemas';
import { onceEach, pushDataOf, tapTarget } from '../tap';

const GROUP = 'g-1';

describe('a push’s data', () => {
  it('reads every kind the server pushes, with or without an item', () => {
    for (const kind of PUSH_KINDS) {
      expect(pushDataOf({ kind, groupId: GROUP, id: 'i-1' })).toEqual({
        kind,
        groupId: GROUP,
        id: 'i-1',
      });
      expect(pushDataOf({ kind, groupId: GROUP })).toEqual({ kind, groupId: GROUP });
    }
  });

  it('ignores anything else: no kind, a kind it does not know, no group, the wrong types', () => {
    for (const data of [
      null,
      undefined,
      'mention',
      {},
      { groupId: GROUP },
      { kind: 'weight', groupId: GROUP },
      { kind: 'message' },
      { kind: 'message', groupId: '' },
      { kind: 'message', groupId: 7 },
      { kind: 'message', groupId: GROUP, id: 5 },
      { kind: 'message', groupId: GROUP, id: '' },
    ]) {
      expect(pushDataOf(data)).toBeNull();
    }
  });

  it('drops fields the contract does not name', () => {
    expect(pushDataOf({ kind: 'pint', groupId: GROUP, text: 'secret' })).toEqual({
      kind: 'pint',
      groupId: GROUP,
    });
  });
});

describe('where a tap goes', () => {
  it('opens the group chat at its item', () => {
    expect(tapTarget({ kind: 'mention', groupId: GROUP, id: 'i-9' }, GROUP)).toEqual({
      kind: 'chat_item',
      itemId: 'i-9',
    });
  });

  it('opens the newest page when the push names no item', () => {
    expect(tapTarget({ kind: 'trained_today', groupId: GROUP }, GROUP)).toEqual({
      kind: 'chat_newest',
    });
  });

  it('goes nowhere for a group the person is no longer in, or no group at all', () => {
    expect(tapTarget({ kind: 'message', groupId: 'g-old', id: 'i-1' }, GROUP)).toEqual({
      kind: 'nowhere',
    });
    expect(tapTarget({ kind: 'message', groupId: GROUP, id: 'i-1' }, null)).toEqual({
      kind: 'nowhere',
    });
  });

  it('goes nowhere for data it cannot read (the phone’s own dry question has none)', () => {
    expect(tapTarget({}, GROUP)).toEqual({ kind: 'nowhere' });
    expect(tapTarget(undefined, GROUP)).toEqual({ kind: 'nowhere' });
  });
});

describe('each tap once in a run of the app', () => {
  it('takes an id the first time and never again, whoever asks', () => {
    const firstTime = onceEach();
    expect(firstTime('tap-1')).toBe(true);
    // the tabs mount again (a sign-out and sign-in): the launch tap is offered a second time
    expect(firstTime('tap-1')).toBe(false);
    expect(firstTime('tap-2')).toBe(true);
    expect(firstTime('tap-1')).toBe(false);
    expect(firstTime('tap-2')).toBe(false);
  });

  it('keeps its own ids: two runs do not share them', () => {
    const one = onceEach();
    const other = onceEach();
    expect(one('tap-1')).toBe(true);
    expect(other('tap-1')).toBe(true);
  });
});

describe('the EAS project id', () => {
  it('is read from the app config’s extra.eas.projectId', () => {
    expect(projectIdOf({ extra: { eas: { projectId: 'from-the-config' } } })).toBe(
      'from-the-config',
    );
  });

  it('is none when the config has none', () => {
    for (const config of [null, undefined, {}, { extra: {} }, { extra: { eas: {} } }]) {
      expect(projectIdOf(config)).toBeNull();
    }
    expect(projectIdOf({ extra: { eas: { projectId: '  ' } } })).toBeNull();
  });

  it('app.json has the linked project’s, so a phone with permission registers', () => {
    const app = JSON.parse(readFileSync(path.resolve(__dirname, '../../../app.json'), 'utf8')) as {
      expo: unknown;
    };
    expect(projectIdOf(app.expo)).toBe(APP_IDENTITY.eas.projectId);
  });

  it('comes from the app’s config at run time and is never a literal in the code', () => {
    const native = readFileSync(path.resolve(__dirname, '../native.ts'), 'utf8');
    expect(native).toContain('projectIdOf(Constants.expoConfig)');
    expect(native).toContain('getExpoPushTokenAsync({ projectId, devicePushToken })');
    const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
    for (const file of ['native.ts', 'project-id.ts', 'registration.ts', 'use-push.ts']) {
      const source = readFileSync(path.resolve(__dirname, '..', file), 'utf8');
      expect(source, file).not.toMatch(UUID);
      expect(source, file).not.toMatch(/projectId:\s*['"`]/);
    }
  });
});

describe('only an Expo push token is sent', () => {
  it('takes both spellings, and nothing else', () => {
    expect(isExpoPushToken('ExponentPushToken[abc]')).toBe(true);
    expect(isExpoPushToken('ExpoPushToken[abc]')).toBe(true);
    for (const token of ['', 'abc', 'ExponentPushToken[]', 'fcm:abc', 'ExponentPushToken[abc]x']) {
      expect(isExpoPushToken(token)).toBe(false);
    }
  });
});

describe('the notification settings round trip', () => {
  const SETTINGS = {
    friendsCheckIns: true,
    quietHours: { from: '22:00', to: '07:00' },
    muted: false,
  };

  it('reads them', async () => {
    const server = fakeServer({ 'GET /v1/me/notifications': { status: 200, body: SETTINGS } });
    expect(await readNotifications(server.client)).toEqual(SETTINGS);
  });

  it('sends all three and keeps what the server answered', async () => {
    const next = { friendsCheckIns: false, quietHours: null, muted: true };
    const server = fakeServer({ 'PUT /v1/me/notifications': { status: 200, body: next } });
    expect(await saveNotifications(server.client, next)).toEqual(next);
    expect(server.bodies()).toEqual([next]);
  });

  it('passes on a mute with no group (404 no_group)', async () => {
    const server = fakeServer({ 'PUT /v1/me/notifications': refused(404, 'no_group') });
    await expect(
      saveNotifications(server.client, { ...SETTINGS, muted: true }),
    ).rejects.toMatchObject({ code: 'no_group' });
  });

  it('refuses quiet hours that are not HH:MM, or whose ends are the same', () => {
    const parse = (quietHours: unknown) =>
      NotificationsSchema.safeParse({ ...SETTINGS, quietHours }).success;
    expect(parse(null)).toBe(true);
    expect(parse({ from: '23:30', to: '06:00' })).toBe(true);
    expect(parse({ from: '22:00', to: '22:00' })).toBe(false);
    expect(parse({ from: '24:00', to: '07:00' })).toBe(false);
    expect(parse({ from: '7:00', to: '22:00' })).toBe(false);
  });
});

describe('quiet hours', () => {
  it('reads and writes the clock', () => {
    expect(minutesOf('07:30')).toBe(450);
    expect(clockOf(450)).toBe('07:30');
    expect(clockOf(24 * 60 + 30)).toBe('00:30');
    expect(clockOf(-30)).toBe('23:30');
  });

  it('moves an end by half an hour, round midnight', () => {
    expect(moved({ from: '22:00', to: '07:00' }, 'from', 1)).toEqual({
      from: '22:30',
      to: '07:00',
    });
    expect(moved({ from: '23:30', to: '07:00' }, 'from', 1)).toEqual({
      from: '00:00',
      to: '07:00',
    });
    expect(moved({ from: '22:00', to: '00:00' }, 'to', -1)).toEqual({ from: '22:00', to: '23:30' });
  });

  it('never moves one end onto the other', () => {
    expect(moved({ from: '06:30', to: '07:00' }, 'from', 1)).toEqual({
      from: '07:30',
      to: '07:00',
    });
    expect(moved({ from: '22:00', to: '22:30' }, 'to', -1)).toEqual({ from: '22:00', to: '21:30' });
  });

  it('brings a time set between the steps to the step it passes first', () => {
    expect(moved({ from: '22:10', to: '07:00' }, 'from', 1)).toEqual({
      from: '22:30',
      to: '07:00',
    });
    expect(moved({ from: '22:10', to: '07:00' }, 'from', -1)).toEqual({
      from: '22:00',
      to: '07:00',
    });
  });

  it('turns on at the server’s own default', () => {
    expect(quietOn()).toEqual({ from: '22:00', to: '07:00' });
  });
});
