// A picture to Chef (US-209): offered only in Chef's thread and only while the server lets Chef read
// one; uploaded only after the words pass the screen; named on the turn by its id; kept in the
// thread by its id, words and size (never its bytes); a thread kept before photos still reads;
// and a refused picture says the one plain sentence.

import { describe, expect, it, vi } from 'vitest';

import { chunked, flush } from '../../api/__tests__/fake-transport';
import { ApiError } from '../../api/errors';
import { fakeServer } from '../../onboarding/__tests__/fake-server';
import { ALWAYS_LIVE } from '../../session/generation';
import { memoryStorage } from '../../storage/encrypted-storage';
import { sendTurn } from '../api';
import { takesPhotos } from '../photo-turn';
import { refusalOf } from '../refusals';
import { readThread, ThreadEntrySchema } from '../thread';
import { threadRows } from '../thread-view';
import { createTurns } from '../turns';

const NOW = new Date('2027-01-17T09:00:00.000Z');
const END = 'd:{"type":"end","data":{"replyId":"r-1"}}\n';
const PHOTO = Object.freeze({ id: 'p-1', alt: 'Porridge', width: 1600, height: 1200 });

describe('which thread offers a photo', () => {
  it('Chef’s alone, and only with the capability on', () => {
    expect(takesPhotos('chef', true)).toBe(true);
    expect(takesPhotos('chef', false)).toBe(false);
    expect(takesPhotos('trainer', true)).toBe(false);
    expect(takesPhotos('auto', true)).toBe(false);
  });
});

describe('the turn’s body', () => {
  it('names the photo by its id, and is exactly { text } without one', async () => {
    const server = fakeServer({ 'POST /v1/coaches/chef/turns': { status: 200, body: {} } });
    await sendTurn(server.client, 'chef', 'Is this a good breakfast?', undefined, 'p-1');
    await sendTurn(server.client, 'chef', 'Dinner ideas?');
    expect(server.bodies()).toEqual([
      { text: 'Is this a good breakfast?', photoId: 'p-1' },
      { text: 'Dinner ideas?' },
    ]);
  });
});

describe('a turn with a picture', () => {
  const setup = () => {
    const store = memoryStorage();
    const turns = createTurns({ store, now: () => NOW });
    const base = { coach: 'chef' as const, personId: 'u-1', live: ALWAYS_LIVE };
    return { store, turns, base };
  };

  it('uploads after the screen, opens with the photo’s id and keeps the id, never the bytes', async () => {
    const { store, turns, base } = setup();
    const upload = vi.fn(async () => PHOTO);
    const open = vi.fn(async () => chunked(['0:"Oats, berries and milk."\n', END]));
    expect(await turns.send({ ...base, text: 'What is this?', photo: upload, open })).toEqual({
      kind: 'sent',
    });
    await flush();
    expect(open).toHaveBeenCalledWith('p-1');
    expect(readThread(store, 'u-1', 'chef')[0]).toEqual({
      kind: 'person',
      text: 'What is this?',
      at: NOW.toISOString(),
      photo: PHOTO,
    });
    const rows = threadRows({
      entries: readThread(store, 'u-1', 'chef'),
      passing: [],
      reply: null,
      quickReplies: false,
      now: NOW,
    });
    expect(rows.find((row) => row.kind === 'person')).toMatchObject({ photo: PHOTO });
  });

  it('uploads nothing when the words trip the screen', async () => {
    const { turns, base } = setup();
    const upload = vi.fn(async () => PHOTO);
    const result = await turns.send({
      ...base,
      text: 'I want to kill myself',
      photo: upload,
      open: vi.fn(),
    });
    expect(result).toMatchObject({ kind: 'screened' });
    expect(upload).not.toHaveBeenCalled();
  });

  it('answers a refused upload and keeps nothing', async () => {
    const { store, turns, base } = setup();
    const error = new ApiError('conflict', { status: 413, code: 'photo_too_large' });
    const open = vi.fn();
    const result = await turns.send({
      ...base,
      text: 'Hi',
      photo: () => Promise.reject(error),
      open,
    });
    expect(result).toEqual({ kind: 'refused', error });
    expect(open).not.toHaveBeenCalled();
    expect(readThread(store, 'u-1', 'chef')).toEqual([]);
  });
});

describe('the kept thread', () => {
  it('reads an entry kept before photos and one with a photo', () => {
    const at = NOW.toISOString();
    expect(ThreadEntrySchema.parse({ kind: 'person', text: 'Hi', at })).toEqual({
      kind: 'person',
      text: 'Hi',
      at,
    });
    expect(ThreadEntrySchema.parse({ kind: 'person', text: 'Hi', at, photo: PHOTO }).kind).toBe(
      'person',
    );
  });
});

describe('a refused picture', () => {
  it('says the one sentence, and offers no Try again', () => {
    const error = new ApiError('conflict', { status: 422, code: 'picture_refused' });
    expect(refusalOf(error, 'Chef')).toEqual({
      words: 'Chef couldn’t use that picture. Try another, or ask in words.',
      tryAgain: false,
    });
  });

  it('keeps the other refusals as they were', () => {
    expect(
      refusalOf(new ApiError('conflict', { status: 409, code: 'turn_in_progress' }), 'Chef')
        .tryAgain,
    ).toBe(false);
    expect(
      refusalOf(new ApiError('server', { status: 503, code: 'automatos_busy' }), 'Chef').tryAgain,
    ).toBe(true);
    expect(
      refusalOf(new ApiError('limit', { status: 429, code: 'limit_reached' }), 'Chef').tryAgain,
    ).toBe(false);
  });
});
