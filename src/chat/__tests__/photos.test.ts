// Photos in the group chat (US-209): the new photo line, a check-in with a photo and a message with
// a picture read and drawn; an answer from a server before photos still reads; a line this version
// cannot read is dropped, never the page; who may report and who may delete; and a photo post that
// uploads once and posts once, however often Try again is pressed.

import { describe, expect, it, vi } from 'vitest';

import { newDraft } from '../../photos/draft';
import { preparedForTest } from '../../photos/__tests__/prepared';
import { longPressSheet, messageActions, rowActionsOf, sheetFor } from '../actions';
import { createPosts } from '../posts';
import { itemOf, PageSchema } from '../schemas';
import { chatRows } from '../view';
import { goesToCoach } from '../photo-to-coach';
import { BOB, SAM, checkIn, event, message } from './fixtures';

const PHOTO = Object.freeze({ id: 'p-1', alt: 'A bowl of porridge', width: 1600, height: 1200 });
const NOW = new Date(Date.UTC(2027, 0, 17, 12, 0));

const rowsOf = (...values: unknown[]) =>
  chatRows({
    items: values.map(itemOf).filter((item) => item !== null),
    pending: [],
    live: [],
    safety: null,
    stopped: false,
    now: NOW,
    polledFrom: null,
  }).filter((row) => row.kind !== 'day');

describe('reading photos', () => {
  it('reads a photo line, a check-in with a photo and a message with a picture', () => {
    const line = itemOf(
      event('e-1', 1, 'photo', { member: BOB, photo: PHOTO, caption: 'Leg day.' }),
    );
    expect(line).toMatchObject({ type: 'photo', data: { photo: PHOTO, caption: 'Leg day.' } });
    const withPhoto = itemOf(
      event('e-2', 2, 'check_in', {
        member: BOB,
        type: 'run',
        minutes: 30,
        source: 'manual',
        photo: PHOTO,
      }),
    );
    expect(withPhoto).toMatchObject({ type: 'check_in', data: { photo: PHOTO } });
    expect(itemOf(message('m-1', 3, { photo: PHOTO, photoGone: false }))).toMatchObject({
      photo: PHOTO,
    });
  });

  it('reads an answer from a server before photos: no photo, nothing dropped', () => {
    expect(itemOf(checkIn('e-3', 4))).toMatchObject({ type: 'check_in' });
    const plain = itemOf(message('m-2', 5));
    expect(plain).not.toBeNull();
    expect(
      chatRows({
        items: [plain!],
        pending: [],
        live: [],
        safety: null,
        stopped: false,
        now: NOW,
        polledFrom: null,
      })[1],
    ).not.toHaveProperty('photo');
  });

  it('drops a line this version cannot read, never the page', () => {
    const page = PageSchema.parse({
      items: [message('m-1', 1), event('e-9', 2, 'video', { member: BOB }), message('m-2', 3)],
      before: null,
      after: null,
      more: false,
    });
    expect(page.items.map((item) => item.id)).toEqual(['m-1', 'm-2']);
  });

  it('reads a photo that cannot be read as none, and keeps the message', () => {
    expect(itemOf(message('m-3', 1, { photo: { id: '' }, photoGone: 'yes' }))).toMatchObject({
      photo: null,
      photoGone: false,
    });
  });
});

describe('drawing photos', () => {
  it('draws a photo line and a check-in with its photo as photo rows', () => {
    const rows = rowsOf(
      event('e-1', 1, 'photo', { member: BOB, photo: PHOTO, caption: null }),
      event('e-2', 2, 'check_in', {
        member: SAM,
        type: 'run',
        minutes: 30,
        source: 'manual',
        photo: PHOTO,
      }),
      checkIn('e-3', 3),
    );
    expect(rows.map((row) => row.kind)).toEqual(['photo', 'photo', 'event']);
    expect(rows[0]).toMatchObject({ shape: 'post', name: 'Bob', you: false, text: null });
    expect(rows[1]).toMatchObject({ shape: 'checkIn', you: true });
  });

  it('keeps the cheer on a friend’s check-in with a photo; none on a photo line or their own', () => {
    const cheers = { count: 2, you: false, by: [SAM] };
    const trained = { type: 'run', minutes: 30, source: 'manual', photo: PHOTO };
    const rows = rowsOf(
      { ...event('e-1', 1, 'check_in', { ...trained, member: BOB }), cheers },
      { ...event('e-2', 2, 'check_in', { ...trained, member: SAM }), cheers },
      event('e-3', 3, 'photo', { member: BOB, photo: PHOTO, caption: null }),
    );
    expect(rows.map((row) => row.kind)).toEqual(['photo', 'photo', 'photo']);
    expect(rows[0]).toMatchObject({ cheer: { eventId: 'e-1', count: 2, you: false } });
    expect(rows[1]).toMatchObject({ cheer: null });
    expect(rows[2]).toMatchObject({ cheer: null });
  });

  it('puts a message’s picture on its row, or says it was deleted', () => {
    const [shown, gone] = rowsOf(
      message('m-1', 1, { photo: PHOTO }),
      message('m-2', 2, { photoGone: true }),
    );
    expect(shown).toMatchObject({ kind: 'friend', photo: PHOTO });
    expect(gone).toMatchObject({ kind: 'friend', photoGone: true });
  });
});

describe('what a photo row offers', () => {
  it('another’s photo line is reported and its member blocked, like a message', () => {
    const [row] = rowsOf(event('e-1', 1, 'photo', { member: BOB, photo: PHOTO, caption: null }));
    const actions = messageActions(row!);
    expect(actions).toMatchObject({
      report: { kind: 'item', itemId: 'e-1' },
      block: { memberId: 'm-bob' },
    });
    expect(actions?.remove).toBeUndefined();
  });

  it('another’s check-in with a photo is reported by its item', () => {
    const [row] = rowsOf(
      event('e-2', 1, 'check_in', {
        member: BOB,
        type: 'run',
        minutes: 30,
        source: 'manual',
        photo: PHOTO,
      }),
    );
    expect(messageActions(row!)?.report).toEqual({ kind: 'item', itemId: 'e-2' });
  });

  it('the person’s own photo offers Delete photo and nothing else, straight from a long press', () => {
    const [line, own] = rowsOf(
      event('e-1', 1, 'photo', { member: SAM, photo: PHOTO, caption: 'Mine.' }),
      message('m-1', 2, { author: { type: 'member', ...SAM }, photo: PHOTO }),
    );
    for (const row of [line!, own!]) {
      const actions = messageActions(row);
      expect(actions).toMatchObject({ report: null, remove: { photoId: 'p-1' } });
      expect(rowActionsOf(actions!)).toEqual([{ name: 'deletePhoto', label: 'Delete photo' }]);
      expect(longPressSheet(actions!)).toEqual({ kind: 'deletePhoto', target: { photoId: 'p-1' } });
      expect(sheetFor(actions!, 'report')).toEqual({ kind: 'none' });
    }
  });

  it('the person’s own message without a picture still offers nothing', () => {
    const [own] = rowsOf(message('m-1', 1, { author: { type: 'member', ...SAM } }));
    expect(messageActions(own!)).toBeNull();
  });
});

describe('a photo post', () => {
  const ITEM = itemOf(event('e-7', 1, 'photo', { member: SAM, photo: PHOTO, caption: 'Leg day.' }));
  const live = () => true;

  it('uploads once and posts once, with the words as its caption, however often it is tried', async () => {
    const posts = createPosts({ newId: () => 'post-1' });
    const upload = vi.fn(async () => ({ id: 'p-1', width: 1600, height: 1200 }));
    const sendPhoto = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(ITEM);
    const send = vi.fn();
    const posted = vi.fn();
    const photo = { draft: newDraft(preparedForTest(), 'key-1'), toCoach: false };
    const first = await posts.post({
      text: ' Leg day. ',
      mentions: [],
      send,
      live,
      photo,
      photos: { upload, sendPhoto, posted },
    });
    expect(first.kind).toBe('notSent');
    expect(posted).not.toHaveBeenCalled();
    expect(posts.state().pending[0]?.photo?.draft.uploaded).toEqual({
      id: 'p-1',
      width: 1600,
      height: 1200,
    });
    const again = await posts.retry('post-1', send, live, { upload, sendPhoto, posted });
    expect(again?.kind).toBe('posted');
    expect(posted).toHaveBeenCalledTimes(1);
    expect(posted.mock.calls[0]?.[0]).toMatchObject({ key: 'key-1' });
    expect(upload).toHaveBeenCalledTimes(1);
    expect(sendPhoto).toHaveBeenNthCalledWith(2, {
      photoId: 'p-1',
      alt: null,
      caption: 'Leg day.',
    });
    expect(send).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(posts.state().saved.map((item) => item.id)).toEqual(['e-7']);
  });

  it('rides the message to a coach when Chef reads pictures and a coach is named', async () => {
    const posts = createPosts({ newId: () => 'post-2' });
    const upload = vi.fn(async () => ({ id: 'p-2', width: 800, height: 600 }));
    const sendPhoto = vi.fn();
    const saved = itemOf(message('m-9', 1, { author: { type: 'member', ...SAM } }));
    const send = vi.fn(async () => ({ kind: 'posted' as const, item: saved! }));
    const mentions = [{ type: 'coach' as const, coach: 'chef' as const }];
    const photo = {
      draft: newDraft(preparedForTest(), 'key-2'),
      toCoach: goesToCoach(mentions, true),
    };
    await posts.post({
      text: '@Chef what is this?',
      mentions,
      send,
      live,
      photo,
      photos: { upload, sendPhoto },
    });
    expect(send).toHaveBeenCalledWith({
      text: '@Chef what is this?',
      mentions,
      replyTo: null,
      photo: { photoId: 'p-2', alt: null },
    });
    expect(sendPhoto).not.toHaveBeenCalled();
  });

  it('goes as a photo line, seen by no coach, while Chef does not read pictures', () => {
    const mentions = [{ type: 'coach' as const, coach: 'chef' as const }];
    expect(goesToCoach(mentions, false)).toBe(false);
    expect(goesToCoach([{ type: 'member', memberId: 'm-bob' }], true)).toBe(false);
  });
});
