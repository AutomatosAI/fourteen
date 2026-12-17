// "What can I cook from this?" (PRD-004 US-415): the photo sent once and named again, the one typed
// line screened before anything goes, and each refusal in words of its own. And what a test can
// read from the screens' source (there is no React renderer here): the button only while the server
// lets Chef look at a photo, and the photo only through src/photos.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { createApiClient } from '../../api/client';
import { ApiError, type ApiErrorKind } from '../../api/errors';
import {
  fakeTransport,
  hangUntilAborted,
  jsonReply,
  SERVER,
} from '../../api/__tests__/fake-transport';
import { takesPhotos } from '../../coaches/photo-turn';
import { newDraft } from '../../photos/draft';
import { PHOTO_COPY } from '../../photos/strings';
import { preparedForTest } from '../../photos/__tests__/prepared';
import { requestRecipeDraft } from '../api';
import { FIRST_PHOTO, preparePhotoAsk } from '../ask';
import { photoSender, photoStateOfError, photoStateOfRead, PhotoNotSentError } from '../photo-ask';
import { ASK_COPY, COOK_COPY } from '../strings';
import { RECIPE } from './fixtures';

const source = (file: string) => readFileSync(join(__dirname, '..', '..', file), 'utf8');
const refused = (status: number, code: string, kind: ApiErrorKind = 'conflict') =>
  new ApiError(kind, { status, code });
const wordsOf = (error: unknown) => {
  const state = photoStateOfError(error);
  return state.kind === 'failed' ? state.words : null;
};

describe('what goes with the photo', () => {
  it('is how long, how many it serves and what to avoid, and never what is in the fridge', () => {
    expect(preparePhotoAsk({ ...FIRST_PHOTO, serves: 40, avoid: '  No nuts ' })).toEqual({
      ok: true,
      ask: { minutes: 30, serves: 12, avoid: 'No nuts' },
    });
    expect(preparePhotoAsk(FIRST_PHOTO)).toMatchObject({ ask: { avoid: null } });
  });

  it('is screened first: a hit, or a line too long, sends nothing', () => {
    expect(preparePhotoAsk({ ...FIRST_PHOTO, avoid: 'My hands are shaking' })).toEqual({
      ok: false,
      problem: { kind: 'safety', topic: 'withdrawal' },
    });
    expect(preparePhotoAsk({ ...FIRST_PHOTO, avoid: 'x'.repeat(301) }).ok).toBe(false);
  });

  it('is sent as the server takes it', async () => {
    const transport = fakeTransport(() => jsonReply(200, { draft: RECIPE }));
    const client = createApiClient({ server: SERVER, getToken: async () => 'token', transport });
    const read = await requestRecipeDraft(client, {
      photoId: 'p-1',
      minutes: 30,
      serves: 2,
      avoid: null,
    });
    expect(read).toEqual({ kind: 'draft', content: RECIPE });
    expect(JSON.parse(String(transport.calls[0]?.body))).toEqual({
      photoId: 'p-1',
      minutes: 30,
      serves: 2,
      avoid: null,
    });
  });
});

describe('the photo is sent once', () => {
  it('asking again names the same photo and never uploads it twice', async () => {
    const upload = vi.fn(async () => ({ id: 'p-1', width: 1600, height: 1200 }));
    const photoId = photoSender(newDraft(preparedForTest(), 'key-1'), upload);
    expect(await photoId()).toBe('p-1');
    expect(await photoId()).toBe('p-1');
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('an upload that failed goes again with the same key', async () => {
    const upload = vi
      .fn(async () => ({ id: 'p-1', width: 1600, height: 1200 }))
      .mockRejectedValueOnce(new ApiError('network', {}));
    const draft = newDraft(preparedForTest(), 'key-1');
    const photoId = photoSender(draft, upload);
    await expect(photoId()).rejects.toBeInstanceOf(PhotoNotSentError);
    expect(await photoId()).toBe('p-1');
    expect(upload.mock.calls).toEqual([
      [draft.photo, 'key-1'],
      [draft.photo, 'key-1'],
    ]);
  });
});

describe('each refusal has its own words', () => {
  it('no food seen, photo gone: another photo, and no Try again with the same one', () => {
    expect(photoStateOfError(refused(422, 'picture_refused'))).toEqual({
      kind: 'failed',
      words: COOK_COPY.noFood,
      tryAgain: false,
    });
    expect(photoStateOfError(refused(404, 'photo_not_found'))).toEqual({
      kind: 'failed',
      words: COOK_COPY.gone,
      tryAgain: false,
    });
  });

  it('held back by the safety gate: nothing of the recipe is shown', () => {
    expect(photoStateOfRead({ kind: 'held' })).toEqual({
      kind: 'failed',
      words: COOK_COPY.held,
      tryAgain: true,
    });
    expect(photoStateOfRead({ kind: 'draft', content: RECIPE })).toEqual({
      kind: 'shown',
      content: RECIPE,
    });
  });

  it('too slow is not said as no connection', async () => {
    const transport = fakeTransport(hangUntilAborted);
    const client = createApiClient({
      server: SERVER,
      getToken: async () => 'token',
      transport,
      timeoutMs: 5,
    });
    const slow = await client
      .request({ method: 'GET', path: '/v1/me' })
      .catch((error: unknown) => error);
    expect(photoStateOfError(slow)).toEqual({
      kind: 'failed',
      words: COOK_COPY.tooSlow,
      tryAgain: true,
    });
    expect(wordsOf(new ApiError('network', {}))).not.toBe(COOK_COPY.tooSlow);
  });

  it('a draft Chef could not make, as any draft', () => {
    const couldNot = ASK_COPY.couldNot('Chef', 'recipe');
    expect(wordsOf(refused(502, 'draft_failed', 'server'))).toBe(couldNot);
    expect(photoStateOfRead({ kind: 'unreadable' })).toMatchObject({ words: couldNot });
  });

  it('a consent or a setting that changed has the person read again', () => {
    expect(photoStateOfError(refused(403, 'photos_consent_required', 'forbidden'))).toMatchObject({
      words: COOK_COPY.consent,
      personChanged: true,
    });
    expect(photoStateOfError(refused(400, 'invalid_request'))).toMatchObject({
      words: COOK_COPY.off,
      tryAgain: false,
      personChanged: true,
    });
  });

  it('a photo refused as it was sent says what is wrong with the photo', () => {
    const notSent = (status: number, code: string, kind?: ApiErrorKind) =>
      wordsOf(new PhotoNotSentError(refused(status, code, kind)));
    expect(notSent(413, 'photo_too_large')).toBe(PHOTO_COPY.tooLarge);
    expect(notSent(415, 'photo_not_supported')).toBe(PHOTO_COPY.notSupported);
    expect(notSent(429, 'limit_reached', 'limit')).toBe(PHOTO_COPY.limit);
    expect(notSent(403, 'photos_consent_required', 'forbidden')).toBe(COOK_COPY.consent);
    expect(wordsOf(refused(429, 'limit_reached', 'limit'))).not.toBe(PHOTO_COPY.limit);
  });

  it('no two of them are the same, and none holds a figure', () => {
    const all = Object.values(COOK_COPY);
    expect(new Set(all).size).toBe(all.length);
    expect(all.filter((words) => /\d|calorie|portion|weigh/i.test(words))).toEqual([]);
  });
});

describe('where it is offered', () => {
  it('only Chef, and only while the server lets Chef look at a photo', () => {
    expect(takesPhotos('chef', true)).toBe(true);
    expect(takesPhotos('chef', false)).toBe(false);
    expect(source('book/CookEntry.tsx')).toContain('if (!useChefPhotos()) return null;');
    expect(source('book/CookScreen.tsx')).toContain('if (!offered) return <Redirect');
    expect(source('book/BookScreen.tsx')).toContain("kind === 'recipe' ? <CookEntry />");
    expect(source('coaches/ThreadScreen.tsx')).toContain("coach === 'chef' ? <CookBar />");
  });

  it('gets the photo through the photos module, its consent first', () => {
    const screen = source('book/CookScreen.tsx');
    expect(screen).toContain('<AddPhotoPanel');
    expect(screen).toContain('<PhotoConsentStep');
    expect(screen).toContain('<ShownDraft');
  });
});
