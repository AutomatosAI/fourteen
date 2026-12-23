// Agreeing (docs/api.md POST /v1/consent): the version is sent, and each refusal has its own words:
// the wording moved (409 consent_version_stale), the answer kept but not finished (502
// automatos_unavailable, Try again), anything else in the taxonomy's words.

import { describe, expect, it } from 'vitest';

import { API_ERROR_COPY } from '../../api/strings';
import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { agree, agreeRefusal, appIsBehind, firstRunVersion, wordingVersion } from '../consent';
import {
  healthOffered,
  moreOffered,
  needsHealthConsent,
  needsMoreConsent,
  needsSharedConsent,
  sharedOffered,
} from '../health';
import { CONSENT_NOTES, CONSENT_VERSION } from '../strings';

async function refusalOf(status: number, code: string) {
  const server = fakeServer({ 'POST /v1/consent': refused(status, code) });
  return agree(server.client).then(
    () => null,
    (error: unknown) => error,
  );
}

describe('agree', () => {
  it("sends the wording's version and reads the answer", async () => {
    const server = fakeServer({
      'POST /v1/consent': { status: 200, body: { agreed: true, version: CONSENT_VERSION } },
    });
    await agree(server.client);
    expect(server.bodies()).toEqual([{ version: CONSENT_VERSION }]);
  });

  it('a stale version asks the person to read it again', async () => {
    expect(agreeRefusal(await refusalOf(409, 'consent_version_stale'))).toEqual({
      words: CONSENT_NOTES.changed,
      readAgain: true,
    });
  });

  it('Automatos not taking it offers Try again, in words', async () => {
    expect(agreeRefusal(await refusalOf(502, 'automatos_unavailable'))).toEqual({
      words: CONSENT_NOTES.notFinished,
      readAgain: false,
    });
  });

  it('another agreeing call still recording it (503 automatos_busy) offers Try again too', async () => {
    expect(agreeRefusal(await refusalOf(503, 'automatos_busy'))).toEqual({
      words: CONSENT_NOTES.notFinished,
      readAgain: false,
    });
  });

  it('anything else is the taxonomy’s words', async () => {
    expect(agreeRefusal(await refusalOf(500, 'server_error')).words).toBe(API_ERROR_COPY.server);
  });

  it('knows when the server has moved past this app’s wording', () => {
    expect(appIsBehind('2027-03')).toBe(false);
    expect(appIsBehind('2027-04')).toBe(false);
    expect(appIsBehind('2027-09')).toBe(true);
  });

  it('against a server still on an older wording it knows, shows and records that one', () => {
    expect(appIsBehind('2027-02')).toBe(false);
    expect(appIsBehind('2027-01')).toBe(false);
    expect(wordingVersion('2027-02')).toBe('2027-02');
    expect(wordingVersion('2027-03')).toBe('2027-03');
    expect(wordingVersion('2027-04')).toBe('2027-04');
    expect(wordingVersion('2027-09')).toBe(CONSENT_VERSION);
    expect(wordingVersion(undefined)).toBe(CONSENT_VERSION);
  });

  it('a new person agrees to the whole wording at the start when the server takes it', () => {
    const consent = { agreed: false, version: null, current: '2027-03', photos: false };
    expect(firstRunVersion({ ...consent, more: false, shared: false })).toBe('2027-06');
    expect(firstRunVersion({ ...consent, more: false })).toBe('2027-05');
    expect(firstRunVersion(consent)).toBe('2027-03');
    expect(firstRunVersion({ ...consent, current: '2027-02' })).toBe('2027-02');
    expect(firstRunVersion(undefined)).toBe(CONSENT_VERSION);
  });
});

describe('the health wording (PRD-003 section 8)', () => {
  const consent = (over: Record<string, unknown>) => ({
    agreed: true,
    version: '2027-02',
    current: '2027-03',
    photos: true,
    ...over,
  });

  it('is offered by a server that names it; an older server offers neither switch', () => {
    expect(healthOffered(consent({ health: false }))).toBe(true);
    expect(healthOffered(consent({ health: true }))).toBe(true);
    expect(healthOffered(consent({}))).toBe(false);
    expect(healthOffered(consent({ health: false, current: '2027-02' }))).toBe(false);
  });

  it('the week ahead is offered by a server that names it, and asked for until agreed', () => {
    expect(moreOffered(consent({}))).toBe(false);
    expect(moreOffered(consent({ more: false }))).toBe(true);
    expect(needsMoreConsent(consent({ more: false }))).toBe(true);
    expect(needsMoreConsent(consent({ more: true }))).toBe(false);
  });

  it('training together and a group’s dinners are offered by a server that names them, and asked for until agreed', () => {
    expect(sharedOffered(consent({ more: true }))).toBe(false);
    expect(sharedOffered(consent({ shared: false }))).toBe(true);
    expect(needsSharedConsent(consent({ more: true, shared: false }))).toBe(true);
    expect(needsSharedConsent(consent({ shared: true }))).toBe(false);
  });

  it('is asked for until the person agreed to it', () => {
    expect(needsHealthConsent(consent({ health: false }))).toBe(true);
    expect(needsHealthConsent(consent({}))).toBe(true);
    expect(needsHealthConsent(consent({ health: true }))).toBe(false);
  });
});
