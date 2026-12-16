// The phone's "token changed" event (registration.ts): an iPhone fires it after every ask for the
// token, so a registration the event starts must never ask again, and the two send one PUT.

import { describe, expect, it } from 'vitest';

import { createApiClient } from '../../api/client';
import { fakeTransport, reply, SERVER } from '../../api/__tests__/fake-transport';
import { createPushRegistration, type DeviceToken, type PushPorts } from '../registration';

const TOKEN = 'ExponentPushToken[one]';

describe('an iPhone, where every ask for the token also fires the "token changed" event', () => {
  /** Each ask fires the event with the token just given, as iOS does; the app listens. */
  function iPhone() {
    let asks = 0;
    let onChange: (token: DeviceToken) => void = () => undefined;
    const expoToken: PushPorts['expoToken'] = async (_projectId, deviceToken) => {
      if (deviceToken !== undefined) return `ExponentPushToken[${deviceToken.data}]`;
      asks += 1;
      if (asks > 20) throw new Error('asked without end');
      setTimeout(() => onChange({ type: 'ios', data: 'one' }), 0);
      return TOKEN;
    };
    return {
      asks: () => asks,
      expoToken,
      changesTo: (data: string) => onChange({ type: 'ios', data }),
      listen: (listener: typeof onChange) => {
        onChange = listener;
      },
    };
  }
  const settled = () => new Promise<void>((resolve) => setTimeout(resolve, 60));

  function opened(answerAfterMs: number) {
    const phone = iPhone();
    const transport = fakeTransport(async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, answerAfterMs));
      return reply(204);
    });
    const client = createApiClient({ server: SERVER, getToken: async () => 't', transport });
    const registration = createPushRegistration({
      projectId: () => 'from-the-config',
      permission: async () => 'granted',
      expoToken: phone.expoToken,
      dropDeviceToken: async () => undefined,
      platform: 'ios',
    });
    phone.listen((token) => void registration.register(client, token));
    return { phone, transport, open: () => registration.register(client) };
  }

  it('opening the app asks the phone once and sends one PUT, however slow the server', async () => {
    for (const answerAfterMs of [0, 30]) {
      const { phone, transport, open } = opened(answerAfterMs);
      await open();
      await settled();
      expect(phone.asks()).toBe(1);
      expect(transport.calls.map((call) => call.method)).toEqual(['PUT']);
    }
  });

  it('a token that did change is sent, without asking the phone for it', async () => {
    const { phone, transport, open } = opened(0);
    await open();
    await settled();
    phone.changesTo('two');
    await settled();
    expect(phone.asks()).toBe(1);
    expect(transport.calls).toHaveLength(2);
  });
});
