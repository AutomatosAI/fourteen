// PRD-003's additions to GET /v1/me and POST /v1/consent, and the pint count the app's offer card
// reads: the wording 2027-03 that names health figures (`consent.health`), the two older wordings
// still taken, an older one sent after a newer one changing nothing; the offer from the server's
// settings; and `pint.lastSevenDays` in Today.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { refuseWithoutMoreConsent } from '../consent/more.js';
import { createConsentStore } from '../consent/store.js';
import type { PersonId } from '../people/ids.js';
import { errorOf, harness, type Harness } from './support/harness.js';
import { postMessage, pushedTo, putToken, tokenFor } from './support/actions.js';
import { joined, signedUp, type Someone } from './support/people.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { getJson, joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

type Me = { consent: { agreed: boolean; version: string | null; current: string; photos: boolean; health: boolean }; offer: unknown };

const agree = (h: Harness, who: Someone, version: string) =>
  h.request({ method: 'POST', url: '/v1/consent', headers: who.headers, payload: { version } });

const consentOf = async (h: Harness, who: Someone): Promise<Me['consent']> => (await getJson<Me>(h, who, '/v1/me')).consent;

describe('the wording that names health figures (2027-03)', () => {
  it('adds health to 2027-02, and an older wording sent after a newer one changes nothing', async () => {
    const h = await harness(db, { tuning: { writeBurst: 20 } });
    const ana = await signedUp(h);
    expect((await agree(h, ana, '2027-02')).json()).toEqual({ agreed: true, version: '2027-02' });
    expect(await consentOf(h, ana)).toEqual({ agreed: true, version: '2027-02', current: '2027-03', photos: true, health: false, activity: false, more: false, shared: false });
    expect((await agree(h, ana, '2027-03')).json()).toEqual({ agreed: true, version: '2027-03' });
    const now = { agreed: true, version: '2027-03', current: '2027-03', photos: true, health: true, activity: false, more: false, shared: false };
    expect(await consentOf(h, ana)).toEqual(now);
    for (const older of ['2027-01', '2027-02']) {
      expect((await agree(h, ana, older)).json()).toEqual({ agreed: true, version: older });
      expect(await consentOf(h, ana)).toEqual(now);
    }
    const kept = await db.query('SELECT version FROM consents WHERE person_id = $1 ORDER BY version', [ana.id]);
    expect(kept.rows).toEqual([{ version: '2027-02' }, { version: '2027-03' }]);
  });

  it('still takes 2027-01, which lets the person in with neither photos nor health, and refuses a wording it does not know', async () => {
    const h = await harness(db);
    const bo = await signedUp(h);
    expect(errorOf(await agree(h, bo, '2027-09')).code).toBe('consent_version_stale');
    expect((await agree(h, bo, '2027-01')).statusCode).toBe(200);
    expect(await consentOf(h, bo)).toEqual({ agreed: true, version: '2027-01', current: '2027-03', photos: false, health: false, activity: false, more: false, shared: false });
    expect(errorOf(await h.request({ method: 'GET', url: '/v1/today', headers: bo.headers })).code).toBe('no_group');
  });
});

describe('the wording that names the week ahead (2027-05)', () => {
  it('is taken, names everything before it, and leaves the current wording where it was', async () => {
    const h = await harness(db);
    const cy = await signedUp(h);
    expect((await agree(h, cy, '2027-05')).json()).toEqual({ agreed: true, version: '2027-05' });
    expect(await consentOf(h, cy)).toEqual({ agreed: true, version: '2027-05', current: '2027-03', photos: true, health: true, activity: true, more: true, shared: false });
  });

  it('is what refuseWithoutMoreConsent asks for', async () => {
    const h = await harness(db);
    const di = await signedUp(h);
    await agree(h, di, '2027-04');
    const deps = { consents: createConsentStore(db) };
    const id = di.id as PersonId;
    await expect(refuseWithoutMoreConsent(deps, id)).rejects.toMatchObject({ status: 403, code: 'more_consent_required' });
    await agree(h, di, '2027-05');
    await expect(refuseWithoutMoreConsent(deps, id)).resolves.toBeUndefined();
  });
});

describe('a person on an older wording', () => {
  it('is still pushed to and still in the group, as every wording the gate takes is', async () => {
    const h = await harness(db, { tuning: { personBurst: 100, writeBurst: 20 } });
    setClock(h, '2027-01-12T08:00:00Z');
    const { sam } = await seasonGroup(h);
    const old = await signedUp(h);
    await agree(h, old, '2027-02');
    await h.request({ method: 'PUT', url: '/v1/me/name', headers: old.headers, payload: { displayName: 'Old' } });
    const invite = await h.request({ method: 'POST', url: '/v1/groups/current/invite', headers: sam.headers });
    await joined(h, old, invite.json<{ code: string }>().code);
    expect((await putToken(h, old, tokenFor('old'))).statusCode).toBe(204);
    expect((await postMessage(h, sam, { text: 'Morning' })).statusCode).toBe(201);
    await h.idle();
    expect(pushedTo(h, tokenFor('old'))).toEqual(['Sam posted in the group.']);
  });
});

describe('the offer in GET /v1/me', () => {
  it("answers the server's offer as it is set, and null with none", async () => {
    const offer = { name: 'Quiet Days', iosUrl: 'https://apps.apple.com/app/id1234567890', androidUrl: null };
    const h = await harness(db, { offer });
    const ana = await signedUp(h);
    expect((await getJson<Me>(h, ana, '/v1/me')).offer).toEqual(offer);
    const without = await harness(db);
    expect((await getJson<Me>(without, await signedUp(without), '/v1/me')).offer).toBeNull();
  });
});

describe("Today's pint.lastSevenDays", () => {
  it("counts the person's own presses in the last seven days, no one else's", async () => {
    const h = await harness(db, { tuning: { personBurst: 100, writeBurst: 20 } });
    setClock(h, '2027-01-04T08:00:00Z');
    const { sam } = await seasonGroup(h);
    const bob = await joinsNow(h, sam, 'Bob');
    const press = async (who: Someone, at: string): Promise<void> => {
      setClock(h, at);
      expect((await h.request({ method: 'POST', url: '/v1/pint', headers: who.headers, payload: { tell: 'group' } })).statusCode).toBeLessThan(300);
    };
    await press(sam, '2027-01-05T21:00:00Z');
    await press(sam, '2027-01-09T21:00:00Z');
    await press(sam, '2027-01-12T21:00:00Z');
    await press(bob, '2027-01-12T21:30:00Z');
    setClock(h, '2027-01-13T08:00:00Z');
    const pint = (who: Someone) => getJson<{ pint: { lastSevenDays: number } }>(h, who, '/v1/today').then((today) => today.pint.lastSevenDays);
    expect(await pint(sam)).toBe(2);
    expect(await pint(bob)).toBe(1);
  });
});
