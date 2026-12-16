// The phone's push registration (US-116) over fake ports and a fake server: nothing is sent with no
// project id or no permission, the token is sent once per token and client and again when it
// changes, and leaving takes it back (DELETE /v1/me/push-token) before the phone is cleared, best
// effort: a failure or a call that never answers never stops the leaving.

import { describe, expect, it, vi } from 'vitest';

import { createApiClient } from '../../api/client';
import { fakeTransport, hangUntilAborted, reply, SERVER } from '../../api/__tests__/fake-transport';
import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { memoryStorage } from '../../storage/encrypted-storage';
import { createQueryClient, createQueryPersister } from '../../api/query-client';
import { clearUserData, endUserSession, type ClearUserDataDeps } from '../../session/leave';
import type { Permission } from '../../reminders/schedule';
import { createPushRegistration, type PushPorts } from '../registration';

const TOKEN = 'ExponentPushToken[one]';
const NEXT = 'ExponentPushToken[two]';
const OK = { status: 204 };

function ports(overrides: Partial<PushPorts> & { token?: () => string } = {}): PushPorts {
  const { token = () => TOKEN, ...rest } = overrides;
  return {
    projectId: () => 'from-the-config',
    permission: async (): Promise<Permission> => 'granted',
    expoToken: async () => token(),
    dropDeviceToken: async () => undefined,
    platform: 'ios',
    ...rest,
  };
}

const PUT = 'PUT /v1/me/push-token';
const DELETE = 'DELETE /v1/me/push-token';

describe('registering the phone', () => {
  it('sends the token with the platform once permission is given', async () => {
    const server = fakeServer({ [PUT]: OK });
    await createPushRegistration(ports()).register(server.client);
    expect(server.calls()).toEqual([PUT]);
    expect(server.bodies()).toEqual([{ token: TOKEN, platform: 'ios' }]);
  });

  it('sends nothing, and asks the phone for nothing, with no project id', async () => {
    const server = fakeServer({ [PUT]: OK });
    let asked = 0;
    const registration = createPushRegistration(
      ports({
        projectId: () => null,
        permission: async () => {
          asked += 1;
          return 'granted';
        },
      }),
    );
    await registration.register(server.client);
    expect(server.calls()).toEqual([]);
    expect(asked).toBe(0);
  });

  it('sends nothing without permission, refused or never asked', async () => {
    for (const permission of ['denied', 'undetermined'] as const) {
      const server = fakeServer({ [PUT]: OK });
      await createPushRegistration(ports({ permission: async () => permission })).register(
        server.client,
      );
      expect(server.calls()).toEqual([]);
    }
  });

  it('sends nothing when the phone has no token, or gives one that is not Expo’s', async () => {
    const server = fakeServer({ [PUT]: OK });
    const failing = ports({
      expoToken: async () => {
        throw new Error('no aps-environment');
      },
    });
    await createPushRegistration(failing).register(server.client);
    await createPushRegistration(ports({ token: () => 'device-token' })).register(server.client);
    expect(server.calls()).toEqual([]);
  });

  it('sends a token once, and again when it changes', async () => {
    const server = fakeServer({ [PUT]: OK });
    let token = TOKEN;
    const registration = createPushRegistration(ports({ token: () => token }));
    await registration.register(server.client);
    await registration.register(server.client);
    token = NEXT;
    await registration.register(server.client);
    expect(server.bodies()).toEqual([
      { token: TOKEN, platform: 'ios' },
      { token: NEXT, platform: 'ios' },
    ]);
  });

  it('sends it again for a new session’s client', async () => {
    const first = fakeServer({ [PUT]: OK });
    const second = fakeServer({ [PUT]: OK });
    const registration = createPushRegistration(ports());
    await registration.register(first.client);
    await registration.register(second.client);
    expect([first.calls(), second.calls()]).toEqual([[PUT], [PUT]]);
  });

  it('a refused registration is tried again next time and never throws', async () => {
    const server = fakeServer({ [PUT]: refused(503, 'automatos_busy') });
    const registration = createPushRegistration(ports());
    await expect(registration.register(server.client)).resolves.toBeUndefined();
    await registration.register(server.client);
    expect(server.calls()).toEqual([PUT, PUT]);
  });
});

describe('taking the token back', () => {
  it('sends DELETE with the token it registered, once', async () => {
    const server = fakeServer({ [PUT]: OK, [DELETE]: OK });
    const registration = createPushRegistration(ports());
    await registration.register(server.client);
    await registration.unregister();
    await registration.unregister();
    expect(server.calls()).toEqual([PUT, DELETE]);
    expect(server.bodies()[1]).toEqual({ token: TOKEN });
  });

  it('sends nothing when nothing was registered, or after forget (delete-all)', async () => {
    const server = fakeServer({ [PUT]: OK, [DELETE]: OK });
    const registration = createPushRegistration(ports());
    await registration.unregister();
    await registration.register(server.client);
    registration.forget();
    await registration.unregister();
    expect(server.calls()).toEqual([PUT]);
  });

  it('a refusal never throws', async () => {
    const server = fakeServer({ [PUT]: OK, [DELETE]: refused(500, 'server_error') });
    const registration = createPushRegistration(ports());
    await registration.register(server.client);
    await expect(registration.unregister()).resolves.toBeUndefined();
  });

  it('gives up on a call that never answers', async () => {
    const transport = fakeTransport((request) =>
      request.method === 'PUT' ? reply(204) : hangUntilAborted(request),
    );
    const client = createApiClient({ server: SERVER, getToken: async () => 't', transport });
    const registration = createPushRegistration(ports(), 20);
    await registration.register(client);
    await expect(registration.unregister()).resolves.toBeUndefined();
    expect(transport.calls.map((call) => call.method)).toEqual(['PUT', 'DELETE']);
  });
});

describe('the phone gives up its token when the server could not be told', () => {
  function counting() {
    let dropped = 0;
    return {
      dropped: () => dropped,
      dropDeviceToken: async () => {
        dropped += 1;
      },
    };
  }

  it('not when the server took the token back', async () => {
    const server = fakeServer({ [PUT]: OK, [DELETE]: OK });
    const phone = counting();
    const registration = createPushRegistration(ports(phone));
    await registration.register(server.client);
    await registration.unregister();
    expect(phone.dropped()).toBe(0);
  });

  it('when the server refused, and when it never answered', async () => {
    const server = fakeServer({ [PUT]: OK, [DELETE]: refused(401, 'unauthorized') });
    const refusedPhone = counting();
    const first = createPushRegistration(ports(refusedPhone));
    await first.register(server.client);
    await first.unregister();
    expect(refusedPhone.dropped()).toBe(1);

    const transport = fakeTransport((request) =>
      request.method === 'PUT' ? reply(204) : hangUntilAborted(request),
    );
    const client = createApiClient({ server: SERVER, getToken: async () => 't', transport });
    const hungPhone = counting();
    const second = createPushRegistration(ports(hungPhone), 20);
    await second.register(client);
    await second.unregister();
    expect(hungPhone.dropped()).toBe(1);
  });

  it('when nothing was registered this launch: an earlier launch’s token may still stand', async () => {
    const phone = counting();
    await createPushRegistration(ports(phone)).unregister();
    expect(phone.dropped()).toBe(1);
  });

  it('a phone that cannot, or never answers, never stops the leaving', async () => {
    const throwing = createPushRegistration(
      ports({
        dropDeviceToken: async () => {
          throw new Error('no network');
        },
      }),
    );
    await expect(throwing.unregister()).resolves.toBeUndefined();
    const hanging = createPushRegistration(
      ports({ dropDeviceToken: () => new Promise<void>(() => undefined) }),
      20,
    );
    await expect(hanging.unregister()).resolves.toBeUndefined();
  });
});

describe('a registration still on its way when the person leaves', () => {
  function gate() {
    let open: () => void = () => undefined;
    const opened = new Promise<void>((resolve) => {
      open = resolve;
    });
    return { open, opened };
  }

  it('is not sent when the phone had not yet given its token', async () => {
    const server = fakeServer({ [PUT]: OK, [DELETE]: OK });
    const asking = gate();
    const registration = createPushRegistration(
      ports({
        expoToken: async () => {
          await asking.opened;
          return TOKEN;
        },
      }),
    );
    const registering = registration.register(server.client);
    await registration.unregister();
    asking.open();
    await registering;
    expect(server.calls()).toEqual([]);
  });

  it('is taken back when it lands after the leaving, and sent afresh at the next sign-in', async () => {
    const landing = gate();
    const transport = fakeTransport(async (request) => {
      if (request.method === 'PUT' && transport.calls.length === 1) await landing.opened;
      return reply(204);
    });
    const client = createApiClient({ server: SERVER, getToken: async () => 't', transport });
    const registration = createPushRegistration(ports());
    const registering = registration.register(client);
    await vi.waitFor(() => expect(transport.calls).toHaveLength(1));
    await registration.unregister();
    landing.open();
    await registering;
    expect(transport.calls.map((call) => call.method)).toEqual(['PUT', 'DELETE']);
    // nothing is held as sent: the next person's shell, with its own client, registers again
    await registration.register(
      createApiClient({ server: SERVER, getToken: async () => 'n', transport }),
    );
    expect(transport.calls.map((call) => call.method)).toEqual(['PUT', 'DELETE', 'PUT']);
  });

  it('is sent afresh by the same client when the person stayed while it was on its way', async () => {
    const landing = gate();
    const transport = fakeTransport(async (request) => {
      if (request.method === 'PUT' && transport.calls.length === 1) await landing.opened;
      return reply(204);
    });
    const client = createApiClient({ server: SERVER, getToken: async () => 't', transport });
    const registration = createPushRegistration(ports());
    const registering = registration.register(client);
    await vi.waitFor(() => expect(transport.calls).toHaveLength(1));
    await registration.unregister();
    registration.stayed();
    await registration.register(client);
    expect(transport.calls.map((call) => call.method)).toEqual(['PUT', 'PUT']);
    landing.open();
    await registering;
    // the late one lands on a person still signed in: it is theirs, and is not taken back
    expect(transport.calls.map((call) => call.method)).toEqual(['PUT', 'PUT']);
  });

  it('the phone gives up its token when the late one cannot be taken back', async () => {
    const landing = gate();
    const transport = fakeTransport(async (request) => {
      if (request.method === 'DELETE') return reply(401);
      await landing.opened;
      return reply(204);
    });
    const client = createApiClient({ server: SERVER, getToken: async () => 't', transport });
    let dropped = 0;
    const registration = createPushRegistration(
      ports({
        dropDeviceToken: async () => {
          dropped += 1;
        },
      }),
    );
    const registering = registration.register(client);
    await vi.waitFor(() => expect(transport.calls).toHaveLength(1));
    registration.forget();
    landing.open();
    await registering;
    expect(dropped).toBe(1);
  });
});

describe('a session that is leaving registers nothing more', () => {
  it('a return to the front while the rest of the leaving runs sends nothing', async () => {
    const server = fakeServer({ [PUT]: OK, [DELETE]: OK });
    const registration = createPushRegistration(ports());
    await registration.register(server.client);
    const leaving = registration.unregister();
    await registration.register(server.client); // the app came back while DELETE was on its way
    await leaving;
    await registration.register(server.client); // and again, before the provider signed out
    expect(server.calls()).toEqual([PUT, DELETE]);
  });

  it('nor after a delete-all, and the next session’s client registers', async () => {
    const first = fakeServer({ [PUT]: OK });
    const next = fakeServer({ [PUT]: OK });
    const registration = createPushRegistration(ports());
    await registration.register(first.client);
    registration.forget();
    await registration.register(first.client);
    await registration.register(next.client);
    expect([first.calls(), next.calls()]).toEqual([[PUT], [PUT]]);
  });

  it('registers again when the sign-out stopped and the person is still signed in', async () => {
    const server = fakeServer({ [PUT]: OK, [DELETE]: OK });
    const registration = createPushRegistration(ports());
    await registration.register(server.client);
    await registration.unregister();
    registration.stayed();
    await registration.register(server.client);
    expect(server.calls()).toEqual([PUT, DELETE, PUT]);
  });
});

describe('the one leave path takes the token back first', () => {
  function deps(log: string[], unregisterPush: () => Promise<void>): ClearUserDataDeps {
    const storage = memoryStorage();
    const persister = createQueryPersister(storage);
    return {
      queryClient: createQueryClient(),
      persister: {
        ...persister,
        removeClient: async () => {
          log.push('cache');
          await persister.removeClient();
        },
      },
      provider: { signOut: async () => void log.push('provider') },
      storage: () => storage,
      storagePersistent: () => true,
      keys: { keys: async () => [], remove: async () => undefined },
      unregisterPush,
    };
  }

  it('on Sign out and on an ended session, before anything is cleared', async () => {
    for (const leave of [clearUserData, endUserSession]) {
      const log: string[] = [];
      await leave(deps(log, async () => void log.push('push')));
      expect(log).toEqual(['push', 'cache', 'provider']);
    }
  });

  it('says the person stayed only when Sign out stopped, never for an ended session', async () => {
    const offline = { signOut: async () => Promise.reject(new Error('offline')) };
    for (const [leave, provider, stays] of [
      [clearUserData, offline, 1],
      [endUserSession, offline, 0],
      [clearUserData, { signOut: async () => undefined }, 0],
    ] as const) {
      let stayed = 0;
      const pushStays = () => {
        stayed += 1;
      };
      await leave({ ...deps([], async () => undefined), provider, pushStays }).catch(
        () => undefined,
      );
      expect(stayed).toBe(stays);
    }
  });

  it('a push failure never stops the leaving', async () => {
    for (const leave of [clearUserData, endUserSession]) {
      const log: string[] = [];
      await leave(
        deps(log, async () => {
          throw new Error('offline');
        }),
      );
      expect(log).toEqual(['cache', 'provider']);
    }
  });
});
