// GET /privacy and GET /terms: open to anyone, static, behind the same strict policy as the invite
// page, and true to what the app and the server do (the days, the alcohol line, the contact).

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { GROUP_DINNERS_KEPT_DAYS } from '../dinners/shared-schemas.js';
import { PRIVACY, TERMS, type LegalPage } from '../legal/words.js';
import { LEGAL_PAGE_CSP, legalPageOf } from '../routes/legal-pages.js';
import { escapeHtml } from '../routes/page.js';
import { ROOM_KEPT_MS } from '../together/schemas.js';
import { harness } from './support/harness.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const wordsOf = (page: LegalPage): string =>
  page.sections.flatMap(({ heading, lines }) => [heading, ...lines]).join('\n');

describe.each([
  ['/privacy', PRIVACY],
  ['/terms', TERMS],
] as const)('GET %s', (url, page) => {
  it('answers the whole page with no sign-in, behind a strict policy', async () => {
    const h = await harness(db);
    const answer = await h.request({ method: 'GET', url });
    expect(answer.statusCode).toBe(200);
    expect(answer.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(answer.headers['content-security-policy']).toBe(LEGAL_PAGE_CSP);
    expect(LEGAL_PAGE_CSP).toMatch(/^default-src 'none'; style-src 'sha256-[A-Za-z0-9+/=]+'/);
    expect(LEGAL_PAGE_CSP).not.toContain('unsafe');
    expect(answer.headers['x-frame-options']).toBe('DENY');
    expect(answer.headers['referrer-policy']).toBe('no-referrer');
    expect(answer.headers['set-cookie']).toBeUndefined();
    expect(answer.payload).toBe(legalPageOf(page));
    expect(answer.payload.toLowerCase()).not.toContain('<script');
    expect(answer.payload).not.toMatch(/https?:\/\//);
    for (const { heading, lines } of page.sections) {
      for (const words of [heading, ...lines]) expect(answer.payload).toContain(escapeHtml(words));
    }
    expect(answer.payload).toContain(`href="mailto:${page.contact}"`);
  });

  it('is limited per address as the other open routes are', async () => {
    const h = await harness(db, { tuning: { addressPerWindow: 2, addressWindowMs: 60_000 } });
    const statuses = [];
    for (let i = 0; i < 3; i += 1)
      statuses.push((await h.request({ method: 'GET', url })).statusCode);
    expect(statuses).toEqual([200, 200, 429]);
  });
});

describe('the words', () => {
  it('the privacy policy says what is kept for how long, and what never leaves the phone', () => {
    const words = wordsOf(PRIVACY);
    expect(words).toContain('what the coaches remember: up to 90 days.');
    expect(words).toContain(
      'A report keeps the words, or the photo, that were reported for up to 90 days',
    );
    expect(words).toContain('Your photos: up to 90 days, kept privately.');
    expect(words).toContain('such as where and when it was taken, before we keep it');
    expect(words).toContain('Your weight in kilos. It is never sent to us.');
    expect(words).toContain('A weight percent you share: until you stop sharing it, leave the group');
    expect(words).toContain('at most until 30 days after the season ends');
    expect(words).toContain('never sends it to us');
    expect(words).toContain(
      'Your steps, the distance of a session, your hours asleep and your resting heart rate',
    );
    expect(words).toContain('one total a week (your steps, or the kilometres of your sessions), only while you share it');
    expect(words).toContain('Your hours asleep and your resting heart rate are never shared with a group.');
    expect(words).toContain('It never counts towards the score or the crown, and the coaches never get it.');
    expect(words).toContain('The week’s steps or distance you share: until you stop sharing it, leave the group');
    expect(words).toContain(
      'the drinks you did not have and what one costs. The money you kept too, unless you add it to a group’s goal, and then only that one figure is sent.',
    );
    expect(words).toContain('18 and over');
  });

  it('the privacy policy says what a group sees of training together and of its dinners, and for how long', () => {
    const under = (heading: string) => PRIVACY.sections.find((section) => section.heading === heading)?.lines ?? [];
    expect(under('What your group sees')).toEqual(
      expect.arrayContaining([
        'If you train together: that you joined, the move you’re on and when you finish.',
        'If you share your dinners: the dinners, the shopping list, what you ticked and what you added.',
      ]),
    );
    expect(under('How long')).toContain('A room you trained in: a day. A group’s dinners: two weeks after their week.');
    expect(ROOM_KEPT_MS).toBe(24 * 3_600_000);
    expect(GROUP_DINNERS_KEPT_DAYS).toBe(14);
    expect(under('What stays on your phone').join('\n')).toContain('What you tick on your own shopping list');
  });

  it('the privacy policy says what a workout with the watch keeps, and that no heart rate reaches us', () => {
    const kept = PRIVACY.sections.find((section) => section.heading === 'What stays on your phone')?.lines ?? [];
    expect(kept).toEqual(
      expect.arrayContaining([
        'Your heart rate in a workout: it is shown on your watch and kept in Apple Health. We never receive it.',
        'A workout done with your watch is saved to Apple Health. We receive what a check-in is now: when, how long and what kind.',
      ]),
    );
  });

  it('the privacy policy says once that an iPad is the same as the phone it speaks of', () => {
    const naming = PRIVACY.sections.flatMap(({ lines }) => lines).filter((line) => line.includes('iPad'));
    expect(naming).toEqual([
      'Fourteen runs on an iPad too. Where this page says your phone, or an iPhone, the same is true of an iPad, and what stays on your phone stays on that iPad.',
    ]);
  });

  it('the privacy policy says what the AI company is given from the group and the pint button', () => {
    const words = wordsOf(PRIVACY);
    expect(words).toContain('A press of the pint button is sent to Auto as a message from you');
    expect(words).toContain(
      'the recent group chat, the names the group sees, the latest check-ins',
    );
    expect(words).toContain('goes to Automatos AI and Anthropic with that one message');
    expect(words).toContain(
      'go to Automatos AI and Anthropic with each private message to Auto, Trainer, Physio or Sleep, for that one reply. We do not keep them.',
    );
    expect(words).toContain('Your weight never goes, and Chef and your group never get any of it.');
    expect(words).toContain('Nothing Fourteen reads from Health Connect, on Android, goes to a coach.');
    expect(words).toContain('A check-in you type in by hand is not, and nor is what you write yourself.');
    expect(words).toContain('On an iPhone, if you let the coaches see your week');
    expect(words).toContain('and nothing that rests on a workout read from Health Connect');
    expect(words).toContain('letting the coaches see your week (on an iPhone only)');
    expect(words).toContain(
      'Any other photo you post to your group, and any you add to a check-in, is never sent to a coach.',
    );
  });

  it('the privacy policy says what a delete leaves', () => {
    const words = wordsOf(PRIVACY);
    expect(words).toContain(
      'What other people and the coaches wrote in the group stays, even where it names you, and so does a copy someone saved',
    );
    expect(words).toContain('a scrambled form of your sign-in id');
  });

  it('the terms carry the alcohol line word for word, and say the coaches are AI', () => {
    const words = wordsOf(TERMS);
    expect(words).toContain(
      'This is for cutting out social drinking. If you drink heavily most days, talk to a doctor before you stop: stopping suddenly can be dangerous.',
    );
    expect(words).toContain('Auto, Trainer, Chef, Physio and Sleep are AI, not people.');
  });
});
