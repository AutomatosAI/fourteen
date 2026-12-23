// A workout started on the iPhone starts the watch (PRD-009 US-908): only with a watch that has the
// app, told only the kind of activity, and never in the way of the iPhone's own workout.

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { logger } from '../../lib/logger';
import { startOnWatch } from '../watch-start';

const kit = vi.hoisted(() => ({ startWatchApp: vi.fn(async (_: unknown) => true) }));
vi.mock('@kingstinct/react-native-healthkit', () => kit);

const HAS_ONE = async () => true;
const HAS_NONE = async () => false;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('starting on the watch', () => {
  it('opens the watch app with the kind of activity, and nothing else of the workout', async () => {
    expect(await startOnWatch('strength', HAS_ONE)).toBe(true);
    expect(kit.startWatchApp.mock.calls).toEqual([[{ activityType: 50 }]]);
  });

  it('asks nothing of the system with no watch, or none with the app on it', async () => {
    expect(await startOnWatch('run', HAS_NONE)).toBe(false);
    expect(kit.startWatchApp).not.toHaveBeenCalled();
  });

  it('a refusal, or a watch out of reach, never fails: only its class is logged', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    kit.startWatchApp.mockRejectedValueOnce(new RangeError('of the person’s watch'));
    expect(await startOnWatch('yoga', HAS_ONE)).toBe(false);
    expect(await startOnWatch('yoga', () => Promise.reject(new Error('no link')))).toBe(false);
    expect(warn.mock.calls.map((call) => call.at(-1))).toEqual(['RangeError', 'Error']);
  });

  it('Android starts nothing', async () => {
    const android = await import('../watch-start.android');
    expect(await android.startOnWatch('strength', HAS_ONE)).toBe(false);
    expect(kit.startWatchApp).not.toHaveBeenCalled();
  });
});
