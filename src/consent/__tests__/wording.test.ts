// The consent wording and its version (US-102): what the person agrees to is recorded by version
// (POST /v1/consent), so the words and the version move together. Each version's wording is held
// here by its SHA-256: change a word, or the list of AI companies, and this fails until the
// version changes too and the new version's digest is added. Never edit a recorded digest: a
// version once agreed to keeps its words (the server's current version moves with a new one).

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  ACTIVITY_LINES,
  ACTIVITY_VERSION,
  AI_COMPANIES,
  BEFORE_PHOTOS_VERSION,
  CONSENT_COPY,
  CONSENT_VERSION,
  HEALTH_CONNECT_LINE,
  HEALTH_LINES,
  MORE_LINES,
  MORE_VERSION,
  NOTHING_ADDED,
  PHOTO_LINES,
  PHOTOS_VERSION,
  SHARED_LINES,
  SHARED_VERSION,
  WEEK_AVERAGES_LINE,
} from '../strings';
import {
  addedFor,
  addedSections,
  addedSince,
  ALL_ADDED,
  coachesLine,
  consentSections,
  forStore,
  listInWords,
  policyLine,
  wordingText,
} from '../wording';

/**
 * Every version of the wording, by its digest. Append only. '2027-01' was recorded again three
 * times, before anyone had agreed to it (nothing is released): when the policy line joined the
 * wording, when "Our servers keep" gained the phone's notification address and a report (PRD-001
 * 6.12), and when the AI companies were named.
 * After the first release any change of words is a new version, never a new digest for an old one.
 * '2027-02' added the three photo lines (US-209) and nothing else; recorded again once, before its
 * release, when its coaches' line came to name a photo sent with a group post as well as Chef's.
 * '2027-03' added the health lines (PRD-003 section 8: the weight percent, the week's averages,
 * Physio and Sleep) and says "in kilos" of the weight that stays on the phone; recorded again once,
 * before its release, for those two words.
 * '2027-04' added the steps and distance lines (a week's totals shared with a group, each by its own
 * switch) and nothing else.
 * '2027-05' added the week ahead (PRD-004 section 9): the plan, big nights, dinners, programmes, leagues,
 * the goal's figure, "training now", the weekly marks, and three lines on what stays on the phone.
 * '2027-06' added what people do together (PRD-009 section 9): a room trained in, and a group's dinners.
 */
const WORDING_DIGESTS: Readonly<Record<string, string>> = Object.freeze({
  '2027-01': 'f8cada4015b55a19af7e2231cf670954a310d2485dceb635a7dc519b35771839',
  '2027-02': 'd589370cdcf35ef9fa6a85c1c1a970ea2ac1a9735b65a154edc594320c712fa8',
  '2027-03': '25720f6060fc1c7e36b734454220a2ffdde777a31184d2e67bcfaabe6dcc49e3',
  '2027-04': 'd8e0a8ec2099ea8b5dc1438b7a4a2c83055f70343e881f8a154cf18ca31813cf',
  '2027-05': '8e916e655ef4d8923754a8e54cd93b4488ccbf1bbc46b17fbf9a19ebb48e629d',
  '2027-06': 'b05cfc90811571caf4029006673dee46e6be23269d6dda6395a98fd0af5f1af3',
});

/**
 * The same versions as Android shows them, by their digests. Append only, as above. One line differs
 * from "2027-03" on: the week's averages are not offered on Android, and the line says that nothing
 * read from Health Connect goes to a coach. Recorded before any Android release, so nobody has agreed
 * to another wording there; the versions before "2027-03" are the same on both.
 */
const ANDROID_DIGESTS: Readonly<Record<string, string>> = Object.freeze({
  '2027-01': 'f8cada4015b55a19af7e2231cf670954a310d2485dceb635a7dc519b35771839',
  '2027-02': 'd589370cdcf35ef9fa6a85c1c1a970ea2ac1a9735b65a154edc594320c712fa8',
  '2027-03': '821c66bdce6185b2beae914fbc0777e335abfaa8e229fcc16b641992fd3f93a0',
  '2027-04': '8abd9b6189aebc4b41400ee5477ac67d51581afe0edc6af64a1cd1b7cab3c024',
  '2027-05': 'b72f093ea0d52898fa1db09aebb0a1356dbfb5fe64f8bf6bcb1ee6a5defdfbd6',
  '2027-06': '3c0515a088f6cb31786952ea3753f85869845f55f4dcc653f4750b4dd1263b55',
});

const digest = (text: string) => createHash('sha256').update(text).digest('hex');

describe('the wording and its version', () => {
  it('is the version docs/api.md names', () => {
    expect(CONSENT_VERSION).toBe('2027-03');
    expect(PHOTOS_VERSION).toBe('2027-02');
    expect(BEFORE_PHOTOS_VERSION).toBe('2027-01');
    expect(ACTIVITY_VERSION).toBe('2027-04');
    expect(MORE_VERSION).toBe('2027-05');
    expect(SHARED_VERSION).toBe('2027-06');
  });

  it('keeps every older version word for word: each is 2027-01 plus the lines it added', () => {
    expect(digest(wordingText(AI_COMPANIES, NOTHING_ADDED))).toBe(
      WORDING_DIGESTS[BEFORE_PHOTOS_VERSION],
    );
    expect(digest(wordingText(AI_COMPANIES, PHOTO_LINES))).toBe(WORDING_DIGESTS[PHOTOS_VERSION]);
    for (const version of Object.keys(WORDING_DIGESTS)) {
      expect(digest(wordingText(AI_COMPANIES, addedFor(version) ?? undefined))).toBe(
        WORDING_DIGESTS[version],
      );
    }
  });

  it('2027-03 only adds lines to 2027-02: one who agreed is asked only for those', () => {
    const added = addedSections(addedSince(PHOTOS_VERSION)).flatMap((section) => section.lines);
    expect(added).toEqual([
      ...HEALTH_LINES.groupSees,
      ...HEALTH_LINES.serversKeep,
      ...HEALTH_LINES.coachesRead,
    ]);
    const full = wordingText();
    for (const line of [...added, ...wordingText(AI_COMPANIES, PHOTO_LINES).split('\n')]) {
      expect(full).toContain(line);
    }
  });

  it('says "in kilos" of the weight that stays, since a percent can be shared; older wordings keep theirs', () => {
    const stays = (added: typeof PHOTO_LINES) => consentSections([], added).at(-1)?.lines;
    expect(stays(ALL_ADDED)).toEqual(['Your raw workouts from Health', 'Your weight in kilos']);
    expect(stays(PHOTO_LINES)).toEqual(['Your raw workouts from Health', 'Your weight']);
    expect(stays(NOTHING_ADDED)).toEqual(['Your raw workouts from Health', 'Your weight']);
  });

  it('2027-04 only adds the steps and distance lines to 2027-03, and names no coach', () => {
    const added = addedSections(addedSince(CONSENT_VERSION, ACTIVITY_VERSION)).flatMap(
      (section) => section.lines,
    );
    expect(added).toEqual([...ACTIVITY_LINES.groupSees, ...ACTIVITY_LINES.serversKeep]);
    expect(ACTIVITY_LINES.coachesRead).toEqual([]);
    const text = added.join('\n');
    expect(text).toContain('if you share them');
    expect(text).toContain('never your sleep, heart rate or weight');
    expect(text).toContain('removes them');
    expect(addedSections(addedSince(ACTIVITY_VERSION))).toEqual([]);
    expect(addedSince(BEFORE_PHOTOS_VERSION, ACTIVITY_VERSION)).toEqual(addedFor(ACTIVITY_VERSION));
  });

  it('2027-05 only adds the week ahead to 2027-04: what the coaches are told of it, and what stays on the phone', () => {
    const sections = addedSections(addedSince(ACTIVITY_VERSION, MORE_VERSION));
    expect(sections.map((section) => section.heading)).toEqual([
      'Your group sees',
      'Our servers keep',
      'The coaches read',
      'Stays on this phone',
    ]);
    expect(sections.flatMap((section) => section.lines)).toEqual([
      ...MORE_LINES.groupSees,
      ...MORE_LINES.serversKeep,
      ...MORE_LINES.coachesRead,
      ...(MORE_LINES.stays ?? []),
    ]);
    const text = sections.flatMap((section) => section.lines).join('\n');
    expect(text).toContain('They never see your name or your figures');
    expect(text).toContain('Never what you drink or what it costs');
    expect(text).toContain('only totals with no names. You can stop it in Settings');
    expect(consentSections([], addedFor(MORE_VERSION) ?? undefined).at(-1)?.lines).toEqual([
      'Your raw workouts from Health',
      'Your weight in kilos',
      ...(MORE_LINES.stays ?? []),
    ]);
    expect(addedSections(addedSince(MORE_VERSION, MORE_VERSION))).toEqual([]);
  });

  it('2027-06 only adds what people do together to 2027-05: no coach is told, and a list kept to oneself still is', () => {
    const sections = addedSections(addedSince(MORE_VERSION, SHARED_VERSION));
    expect(sections.map((section) => section.heading)).toEqual([
      'Your group sees',
      'Our servers keep',
    ]);
    expect(sections.flatMap((section) => section.lines)).toEqual([
      ...SHARED_LINES.groupSees,
      ...SHARED_LINES.serversKeep,
    ]);
    const text = sections.flatMap((section) => section.lines).join('\n');
    expect(text).toContain('that you joined, the move you’re on and when you finish');
    expect(text).toContain('what you ticked and what you added');
    expect(text).toContain('for a day');
    expect(text).toContain('two weeks after their week');
    const whole = consentSections([], addedFor(SHARED_VERSION) ?? undefined);
    expect(whole.at(-1)?.lines).toContain('Your shopping list’s ticks');
    expect(text).toContain('a list you keep to yourself stay on this phone');
    expect(addedSections(addedSince(SHARED_VERSION, SHARED_VERSION))).toEqual([]);
  });

  it('one who agreed before photos is asked for the photo lines and the health lines', () => {
    expect(addedSince(BEFORE_PHOTOS_VERSION)).toEqual(ALL_ADDED);
    expect(addedSections(addedSince(CONSENT_VERSION))).toEqual([]);
    expect(addedSections(addedSince('2027-09'))).toEqual([]);
    expect(addedFor('2027-09')).toBeNull();
  });

  it('names the percent, never the weight, the week to four coaches, and Physio and Sleep as AI', () => {
    const added = addedSections(HEALTH_LINES)
      .flatMap((section) => section.lines)
      .join('\n');
    expect(added).toContain('as a percent, if you share it');
    expect(added).toContain('Never your weight itself');
    expect(added).toContain('Auto, Trainer, Physio or Sleep, if you let coaches see your week');
    expect(added).toContain('a reply may mention them');
    expect(added).toContain('Physio and Sleep are AI too');
  });

  it('names photos, the 90 days, deleting one, and a coach taking one through Automatos AI', () => {
    const added = addedSections(PHOTO_LINES)
      .flatMap((section) => section.lines)
      .join('\n');
    expect(added).toContain('Photos you add to Group or to a check-in');
    expect(added).toContain('90 days at most');
    expect(added).toContain('delete one at any time');
    expect(added).toContain('a food photo for Chef, or one with a group post that asks a coach');
    expect(added).toContain('goes to Automatos AI with that one message');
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

describe('the wording on Android', () => {
  const android = (version: string) => {
    const added = addedFor(version);
    if (added === null) throw new Error(`no lines for ${version}`);
    return forStore(added, 'health-connect');
  };

  it('is recorded for every version, by its own digest', () => {
    expect(Object.keys(ANDROID_DIGESTS)).toEqual(Object.keys(WORDING_DIGESTS));
    for (const [version, recorded] of Object.entries(ANDROID_DIGESTS)) {
      expect(digest(wordingText(AI_COMPANIES, android(version))), version).toBe(recorded);
    }
  });

  it('differs from the iPhone’s in one line, and offers no week', () => {
    for (const version of [CONSENT_VERSION, ACTIVITY_VERSION, MORE_VERSION, SHARED_VERSION]) {
      const iphone = wordingText(AI_COMPANIES, addedFor(version) ?? undefined);
      const text = wordingText(AI_COMPANIES, android(version));
      expect(iphone.replace(WEEK_AVERAGES_LINE, HEALTH_CONNECT_LINE)).toBe(text);
      expect(text).not.toContain('let coaches see your week');
    }
    expect(forStore(ALL_ADDED, 'apple')).toBe(ALL_ADDED);
  });

  it('is what both consent screens draw', () => {
    for (const file of ['ConsentScreen.tsx', 'HealthConsentStep.tsx']) {
      const screen = readFileSync(path.resolve(__dirname, '..', file), 'utf8');
      expect(screen).toMatch(/forStore\(.+, port\.source\)/);
    }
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
