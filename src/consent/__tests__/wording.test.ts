// The consent wording and its version (US-102): what the person agrees to is recorded by version
// (POST /v1/consent), so the words and the version move together. Each version's wording is held
// here by its SHA-256: change a word, or the list of AI companies, and this fails until the
// version changes too and the new version's digest is added. Never edit a recorded digest: a
// version once agreed to keeps its words (the server's current version moves with a new one).

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { AI_COMPANIES, CONSENT_COPY, CONSENT_VERSION } from '../strings';
import { coachesLine, consentSections, listInWords, policyLine, wordingText } from '../wording';

/**
 * Every version of the wording, by its digest. Append only. '2027-01' was recorded again three
 * times, before anyone had agreed to it (nothing is released): when the policy line joined the
 * wording, when "Our servers keep" gained the phone's notification address and a report (PRD-001
 * 6.12), and when the AI companies were named.
 * After the first release any change of words is a new version, never a new digest for an old one.
 */
const WORDING_DIGESTS: Readonly<Record<string, string>> = Object.freeze({
  '2027-01': 'f8cada4015b55a19af7e2231cf670954a310d2485dceb635a7dc519b35771839',
});

const digest = (text: string) => createHash('sha256').update(text).digest('hex');

describe('the wording and its version', () => {
  it('is the version docs/api.md names', () => {
    expect(CONSENT_VERSION).toBe('2027-01');
  });

  it('matches the digest recorded for its version: a word changed means a new version', () => {
    expect(WORDING_DIGESTS[CONSENT_VERSION], `no digest recorded for ${CONSENT_VERSION}`).toBe(
      digest(wordingText()),
    );
  });

  it('fails when a word changes and the version does not (the guard itself)', () => {
    const changed = wordingText().replace('Your weight', 'Your weight, roughly');
    expect(digest(changed)).not.toBe(WORDING_DIGESTS[CONSENT_VERSION]);
  });

  it('holds the policy line the screen draws: a changed line is a new version', () => {
    expect(policyLine()).toBe('Full detail in the Privacy policy.');
    expect(wordingText()).toContain(policyLine());
    const changed = wordingText().replace(policyLine(), 'Some detail in the Privacy policy.');
    expect(digest(changed)).not.toBe(WORDING_DIGESTS[CONSENT_VERSION]);
  });

  it('the screen draws the policy line from the same words the digest holds', () => {
    const screen = readFileSync(path.resolve(__dirname, '../ConsentScreen.tsx'), 'utf8');
    for (const words of [
      'CONSENT_COPY.detailBefore',
      'CONSENT_COPY.privacyPolicy',
      'CONSENT_COPY.detailAfter',
    ]) {
      expect(screen).toContain(words);
    }
  });

  it('counts the AI companies as wording: a new list is a new version', () => {
    expect(digest(wordingText(['A company']))).not.toBe(digest(wordingText([])));
  });

  it('names the companies the privacy policy names (server/src/legal/words.ts)', () => {
    const policy = readFileSync(
      path.resolve(__dirname, '../../../server/src/legal/words.ts'),
      'utf8',
    );
    expect(AI_COMPANIES.length).toBeGreaterThan(0);
    for (const company of AI_COMPANIES) expect(policy).toContain(company);
  });

  it('gives each version one digest, and no two versions the same words', () => {
    const digests = Object.values(WORDING_DIGESTS);
    expect(new Set(digests).size).toBe(digests.length);
  });
});

describe('the wording, as the person reads it (PRD-001 6.12, frame C-04)', () => {
  it('has the four sections in the frame’s order', () => {
    expect(consentSections([]).map((section) => section.heading)).toEqual([
      'Your group sees',
      'Our servers keep',
      'The coaches read',
      'Stays on this phone',
    ]);
  });

  it('reads correctly with no AI company named', () => {
    expect(coachesLine([])).toBe(
      'Auto, Trainer and Chef are AI, run by Automatos AI. They read what you say to them and your numbers, to answer you.',
    );
  });

  it('names the AI companies when the list has them', () => {
    expect(coachesLine(['A'])).toContain('run by Automatos AI on models from A.');
    expect(coachesLine(['A', 'B', 'C'])).toContain('on models from A, B and C.');
  });

  it('lists names in plain words', () => {
    expect(listInWords([])).toBe('');
    expect(listInWords(['A'])).toBe('A');
    expect(listInWords(['A', 'B'])).toBe('A and B');
  });

  it('names the notification address and a report among what the servers keep', () => {
    const keep = consentSections([])[1]?.lines.join('\n') ?? '';
    expect(keep).toContain('notification address');
    expect(keep).toContain('Expo, then to Apple or Google');
    expect(keep).toContain('A report you make');
    expect(keep).toContain('private reply also goes to Automatos AI');
  });

  it('says weight and raw workouts stay on the phone, and that the coaches are AI', () => {
    const text = wordingText([]);
    expect(text).toContain('Your weight');
    expect(text).toContain('Your raw workouts from Health');
    expect(text).toContain('are AI');
    expect(CONSENT_COPY.agree).toBe('Agree and continue');
  });
});
