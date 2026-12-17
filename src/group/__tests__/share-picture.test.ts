// The invite picture (share-picture.ts) over fakes of expo-sharing and react-native-view-shot: the
// captured file is released once the share sheet closes, shared or not (review: no picture left in
// the cache folder).

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { logger } from '../../lib/logger';

import { sharePicture } from '../share-picture';
const shot = vi.hoisted(() => ({
  captureRef: vi.fn(async (_: unknown, __: unknown) => 'file:///tmp/invite.png'),
  releaseCapture: vi.fn((_: string) => undefined),
}));
const sharing = vi.hoisted(() => ({
  isAvailableAsync: vi.fn(async () => true),
  shareAsync: vi.fn(async (_: string, __: unknown) => undefined),
}));

vi.mock('react-native-view-shot', () => shot);
vi.mock('expo-sharing', () => sharing);

const card = { current: null };

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
});

describe('sharing the invite picture', () => {
  it('releases the file once the sheet closes after a share', async () => {
    expect(await sharePicture(card, 'Join')).toBe(true);
    expect(shot.releaseCapture).toHaveBeenCalledWith('file:///tmp/invite.png');
  });

  it('a share sheet closed without sharing is not a failure, and the file is released', async () => {
    // expo-sharing answers the same whether or not anything was sent: nothing is logged or toasted
    sharing.shareAsync.mockResolvedValueOnce(undefined);
    expect(await sharePicture(card, 'My week in Fourteen')).toBe(true);
    expect(shot.releaseCapture).toHaveBeenCalledTimes(1);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('releases the file when the share fails too', async () => {
    sharing.shareAsync.mockRejectedValueOnce(new Error('sheet'));
    expect(await sharePicture(card, 'Join')).toBe(false);
    expect(shot.releaseCapture).toHaveBeenCalledWith('file:///tmp/invite.png');
  });

  it('nothing to release when no picture was made', async () => {
    sharing.isAvailableAsync.mockResolvedValueOnce(false);
    expect(await sharePicture(card, 'Join')).toBe(false);
    shot.captureRef.mockRejectedValueOnce(new Error('view'));
    expect(await sharePicture(card, 'Join')).toBe(false);
    expect(shot.releaseCapture).not.toHaveBeenCalled();
  });
});
