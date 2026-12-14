// The pint button's calls (api.ts): a press carries `{ tell }` and nothing else, and the follow-up
// is acknowledged with no body.

import { describe, expect, it } from 'vitest';

import { fakeServer } from '../../onboarding/__tests__/fake-server';
import { acknowledgeFollowUp, pressPint } from '../api';

describe('the pint button’s calls', () => {
  it('sends { tell } for each choice', async () => {
    const server = fakeServer({ 'POST /v1/pint': { status: 200, body: {} } });
    await pressPint(server.client, 'auto');
    await pressPint(server.client, 'group');
    expect(server.calls()).toEqual(['POST /v1/pint', 'POST /v1/pint']);
    expect(server.bodies()).toEqual([{ tell: 'auto' }, { tell: 'group' }]);
  });

  it('acknowledges the follow-up with no body', async () => {
    const server = fakeServer({ 'DELETE /v1/pint/follow-up': { status: 204 } });
    await acknowledgeFollowUp(server.client);
    expect(server.calls()).toEqual(['DELETE /v1/pint/follow-up']);
    expect(server.bodies()).toEqual([undefined]);
  });
});
