// Push on Android is push on iPhone: an Android phone's Expo token (the same ExponentPushToken[…]
// shape) gets the same message as an iPhone's, every message names the `group` channel and asks for
// high priority (expo.ts says why), and Expo's DeviceNotRegistered drops an Android token at send
// and in a receipt exactly as it drops an iPhone's. Expo is faked; nothing leaves the process.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PUSH_CHANNEL_ID, PUSH_PRIORITY } from '../push/expo.js';
import { harness, type Harness } from './support/harness.js';
import { postMessage, putToken, tokenFor } from './support/actions.js';
import { testDb, type TestDb } from './support/pglite-db.js';
import { joinsNow, seasonGroup, setClock } from './support/season.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const SAM = tokenFor('sam-iphone');
const BOB_IPHONE = tokenFor('bob-iphone');
const ANA_ANDROID = tokenFor('ana-android');
const BOB_ANDROID = tokenFor('bob-android');

/** Sam posts; Bob has an iPhone and an Android phone, Ana an Android phone. */
async function mixed(h: Harness): Promise<void> {
  setClock(h, '2027-01-12T10:00:00Z');
  const { sam } = await seasonGroup(h);
  const bob = await joinsNow(h, sam, 'Bob');
  const ana = await joinsNow(h, sam, 'Ana');
  expect((await putToken(h, sam, SAM, 'ios')).statusCode).toBe(204);
  expect((await putToken(h, bob, BOB_IPHONE, 'ios')).statusCode).toBe(204);
  expect((await putToken(h, bob, BOB_ANDROID, 'android')).statusCode).toBe(204);
  expect((await putToken(h, ana, ANA_ANDROID, 'android')).statusCode).toBe(204);
  expect((await postMessage(h, sam, { text: 'Out tonight?' })).statusCode).toBe(201);
  await h.idle();
}

const tokens = async (): Promise<string[]> =>
  (await db.query('SELECT token FROM push_tokens ORDER BY token')).rows.map((row) => (row as { token: string }).token);

describe('push on Android', () => {
  it('names the group channel and high priority on every message, the same for both platforms', async () => {
    const h = await harness(db);
    await mixed(h);
    expect(PUSH_CHANNEL_ID).toBe('group');
    expect(PUSH_PRIORITY).toBe('high');
    const byToken = new Map(h.expo.sent.map(({ to, ...rest }) => [to, rest]));
    expect([...byToken.keys()].sort()).toEqual([ANA_ANDROID, BOB_ANDROID, BOB_IPHONE].sort());
    for (const message of h.expo.sent) expect(message).toMatchObject({ channelId: 'group', priority: 'high' });
    expect(byToken.get(BOB_ANDROID)).toEqual(byToken.get(BOB_IPHONE));
    expect(byToken.get(ANA_ANDROID)).toEqual(byToken.get(BOB_IPHONE));
  });

  it('drops an Android token Expo calls not registered, at send and in its receipt, as an iPhone one', async () => {
    const h = await harness(db);
    h.expo.goneAtSend.add(BOB_ANDROID);
    await mixed(h);
    expect(await tokens()).toEqual([ANA_ANDROID, BOB_IPHONE, SAM].sort());
    const kept = (await db.query('SELECT ticket_id, token FROM push_tickets')).rows as { ticket_id: string; token: string }[];
    for (const ticket of kept) h.expo.receiptsHeld.set(ticket.ticket_id, ticket.token === ANA_ANDROID ? 'gone' : 'error');
    setClock(h, '2027-01-12T10:16:00Z');
    await h.jobs();
    expect(await tokens()).toEqual([BOB_IPHONE, SAM].sort());
  });
});
