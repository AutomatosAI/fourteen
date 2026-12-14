// Agreeing (docs/api.md POST /v1/consent): the version is sent, and each refusal has its own words:
// the wording moved (409 consent_version_stale), the answer kept but not finished (502
// automatos_unavailable, Try again), anything else in the taxonomy's words.

import { describe, expect, it } from 'vitest';

import { API_ERROR_COPY } from '../../api/strings';
import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { agree, agreeRefusal, appIsBehind } from '../consent';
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
    expect(appIsBehind('2027-01')).toBe(false);
    expect(appIsBehind('2027-02')).toBe(true);
  });
});
