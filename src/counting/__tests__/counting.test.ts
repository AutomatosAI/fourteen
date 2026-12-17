// "Count me in Fourteen's totals" (PRD-004 US-417): drawn only when the server sends `counting`, as
// the server holds it, with a note while the person has not agreed to the wording that names it;
// the call sends a yes or a no and nothing else, and names no group.

import { describe, expect, it } from 'vitest';

import { fakeServer, ME_READY, refused } from '../../onboarding/__tests__/fake-server';
import { MeSchema } from '../../onboarding/me';
import { saveCounting } from '../api';
import { countingRow } from '../counting';
import { COUNTING_COPY } from '../strings';

const me = (fields: Record<string, unknown>, more?: boolean) =>
  MeSchema.parse({ ...ME_READY, ...fields, consent: { ...ME_READY.consent, more } });

describe('the switch in Settings', () => {
  it('is not drawn by a server that does not send it, or before the person is read', () => {
    expect(countingRow(me({}))).toBeNull();
    expect(countingRow(me({ counting: 'yes' }))).toBeNull();
    expect(countingRow(undefined)).toBeNull();
  });

  it('is as the server holds it', () => {
    expect(countingRow(me({ counting: true }, true))).toEqual({ on: true, note: null });
    expect(countingRow(me({ counting: false }, true))).toEqual({ on: false, note: null });
  });

  it('says a person who has not agreed to the lines is not counted', () => {
    expect(countingRow(me({ counting: true }, false))?.note).toBe(COUNTING_COPY.notAgreed);
  });

  it('says what is counted, and that no name is kept', () => {
    expect(COUNTING_COPY.title).toBe('Count me in Fourteen’s totals');
    for (const said of ['opened', 'checked in by hand', 'dry question', 'coach', 'no names']) {
      expect(COUNTING_COPY.detail).toContain(said);
    }
  });
});

describe('the call', () => {
  it('sends the switch alone, and takes 204', async () => {
    const server = fakeServer({ 'PUT /v1/me/counting': { status: 204 } });
    await saveCounting(server.client, false);
    await saveCounting(server.client, true);
    expect(server.calls()).toEqual(['PUT /v1/me/counting', 'PUT /v1/me/counting']);
    expect(server.bodies()).toEqual([{ on: false }, { on: true }]);
  });

  it('passes a refusal on', async () => {
    const server = fakeServer({ 'PUT /v1/me/counting': refused(404, 'not_found') });
    await expect(saveCounting(server.client, false)).rejects.toMatchObject({ code: 'not_found' });
  });
});
