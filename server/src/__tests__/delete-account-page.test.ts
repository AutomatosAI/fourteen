// GET /delete-account: open to anyone, drawn as the privacy policy is, and true to the app and to
// the policy. It names the app and who makes it, gives the in-app steps with the app's own labels
// (read here from the app's strings files at the repository's root, so renaming a label there fails
// this test), the address to write to without the app, and what is kept, with the policy's days.

import { readFileSync } from 'node:fs';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { APP_LABELS, APP_NAME, DELETE_ACCOUNT, DEVELOPER, IN_APP_STEPS, REPORT_KEPT_DAYS } from '../legal/delete-account.js';
import { PRIVACY, type LegalPage } from '../legal/words.js';
import { LEGAL_PAGE_CSP, legalPageOf } from '../routes/legal-pages.js';
import { escapeHtml } from '../routes/page.js';
import { DEFAULT_REPORT_RETENTION_DAYS } from '../settings.js';
import { harness } from './support/harness.js';
import { testDb, type TestDb } from './support/pglite-db.js';

let db: TestDb;

beforeAll(async () => {
  db = await testDb();
});
afterAll(() => db.close());

const URL_PATH = '/delete-account';
const ROOT = new URL('../../../', import.meta.url);
const appFile = (name: string): string => readFileSync(new URL(name, ROOT), 'utf8');
const wordsOf = (page: LegalPage): string => page.sections.flatMap(({ heading, lines }) => [heading, ...lines]).join('\n');

/** The first quoted string (or template with no `${`) the pattern's group 1 finds. */
function quoted(text: string, pattern: RegExp): string {
  const found = pattern.exec(text)?.[1];
  if (found === undefined) throw new Error(`not found: ${pattern.source}`);
  return found;
}

/** The app's labels as its strings files have them today. */
function appLabels(): Record<keyof typeof APP_LABELS, string> {
  const erase = appFile('src/erase/strings.ts');
  const word = quoted(erase, /CONFIRM_WORD = '([^']*)'/);
  const key = (name: string): RegExp => new RegExp(`\\n  ${name}: ['\`]([^'\`$]*(?:\\$\\{CONFIRM_WORD\\}[^'\`$]*)?)['\`],`);
  const of = (name: string): string => quoted(erase, key(name)).replace('${CONFIRM_WORD}', word);
  return {
    me: quoted(appFile('src/places/strings.ts'), /\n {2}me: Object\.freeze\(\{ label: '([^']*)'/),
    settings: quoted(appFile('src/me/strings.ts'), /\n {2}settings: '([^']*)',/),
    row: of('row'),
    confirmLabel: of('confirmLabel'),
    confirmWord: word,
    confirm: of('confirm'),
    deleting: of('deleting'),
    tryAgain: of('tryAgain'),
  };
}

describe('GET /delete-account', () => {
  it('answers the whole page with no sign-in, behind the legal pages’ strict policy', async () => {
    const h = await harness(db);
    const answer = await h.request({ method: 'GET', url: URL_PATH });
    expect(answer.statusCode).toBe(200);
    expect(answer.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(answer.headers['content-security-policy']).toBe(LEGAL_PAGE_CSP);
    expect(answer.headers['x-frame-options']).toBe('DENY');
    expect(answer.headers['referrer-policy']).toBe('no-referrer');
    expect(answer.headers['cache-control']).toBe('no-store');
    expect(answer.headers['set-cookie']).toBeUndefined();
    expect(answer.payload).toBe(legalPageOf(DELETE_ACCOUNT));
    expect(answer.payload.toLowerCase()).not.toContain('<script');
    expect(answer.payload).not.toMatch(/https?:\/\//);
    expect(answer.payload).toContain(`<ol>${IN_APP_STEPS.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}</ol>`);
    expect(answer.payload).toContain(`href="mailto:${PRIVACY.contact}"`);
    expect(answer.payload).toContain('href="/privacy"');
  });

  it('is limited per address as the other open routes are', async () => {
    const h = await harness(db, { tuning: { addressPerWindow: 2, addressWindowMs: 60_000 } });
    const statuses = [];
    for (let i = 0; i < 3; i += 1) statuses.push((await h.request({ method: 'GET', url: URL_PATH })).statusCode);
    expect(statuses).toEqual([200, 200, 429]);
  });

  it('is linked from the privacy policy', async () => {
    const h = await harness(db);
    expect((await h.request({ method: 'GET', url: '/privacy' })).payload).toContain(`href="${URL_PATH}"`);
  });
});

describe('the words', () => {
  const words = wordsOf(DELETE_ACCOUNT);

  it('name the app and who makes it', () => {
    expect(appFile('src/brand/strings.ts')).toContain(`export const APP_NAME = '${APP_NAME}';`);
    expect(DELETE_ACCOUNT.title).toContain('Fourteen');
    expect(words).toContain(`Fourteen is an app made and run by ${DEVELOPER}.`);
    expect(wordsOf(PRIVACY)).toContain(`Fourteen is made and run by ${DEVELOPER}.`);
  });

  it("hold every in-app label equal to the app's strings", () => {
    expect(APP_LABELS).toEqual(appLabels());
  });

  it('give the in-app steps with those labels, in order', () => {
    expect(IN_APP_STEPS).toEqual([
      'Open Fourteen on your phone, signed in to the account you want to delete.',
      'Tap Me in the bar at the bottom of the screen.',
      'Tap Settings.',
      'At the end of Settings, tap Delete all my data.',
      'Read what goes and what stays. Under "Type delete to confirm", type delete, then tap Delete all my data.',
      '"Deleting your data" shows until everything is deleted. Then this phone is cleared and you are back at the start. If it stops, tap Try again.',
    ]);
  });

  it('say how to ask without the app, and that signing out or deleting the app is not enough', () => {
    expect(DELETE_ACCOUNT.contact).toBe(PRIVACY.contact);
    expect(words).toContain(`Write to ${PRIVACY.contact} from the email address you sign in to Fourteen with`);
    expect(words).toContain('Signing out, or deleting the app from your phone, does not delete your account');
  });

  it('say the one thing written to Apple Health, a workout done with the watch', () => {
    expect(words).not.toContain('never wrote to Apple Health');
    expect(words).toContain(
      'Fourteen writes nothing to Health Connect, and only one thing to Apple Health: a workout you do with your Apple Watch.',
    );
    expect(words).toContain('what Apple Health or Health Connect holds stays there, for you to keep or delete.');
  });

  it('say once that an iPad is the same, and where Me is on a wide one', () => {
    const naming = DELETE_ACCOUNT.sections.flatMap(({ lines }) => lines).filter((line) => line.includes('iPad'));
    expect(naming).toEqual([
      'Fourteen runs on an iPad too: where this page says your phone, or an iPhone, the same is true of an iPad. On a wide iPad screen, Me is at the side rather than the bottom.',
    ]);
  });

  it('keep for the days the privacy policy gives, and say what never reached the server', () => {
    expect(REPORT_KEPT_DAYS).toBe(DEFAULT_REPORT_RETENTION_DAYS);
    expect(wordsOf(PRIVACY)).toContain(`A report keeps the words, or the photo, that were reported for up to ${REPORT_KEPT_DAYS} days`);
    expect(words).toContain(`the report keeps those words, or a copy of the photo, for up to ${REPORT_KEPT_DAYS} days`);
    const days = (text: string): string[] => [...text.matchAll(/(\d+) days/g)].map((match) => match[1] ?? '');
    for (const count of days(words)) expect(days(wordsOf(PRIVACY))).toContain(count);
    expect(words).toContain('For about an hour, a scrambled form of your sign-in id');
    expect(words).toContain('Backups can hold deleted data for a few months');
    expect(words).toContain('Your weight in kilos never left your phone');
    expect(words).toContain('Your weight percent, if you shared one with a group.');
  });
});
