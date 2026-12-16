// Share as percent for a person in several groups (PRD-003 US-301): each group shared with is kept
// up to date against its own season, a group whose season is not known yet sends nothing, a new
// season in one group ends only that group's share, and never while a stop for it is in hand. The
// choice and its sheet are the group on screen's, named; the cached answer written is that group's.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { shareOf, withShare, withTyped } from '../../weight/weight';
import { pendingShares, withSeasonsEnded, type Seasons } from '../share';
import { updateShare } from '../sync';
import { ports, RUNNING, SHARED } from './share-ports';

const JUNE = '2027-06-01';
const JUNE_RUNNING = { state: 'running', startsOn: JUNE } as const;
/**
 * Shared with g-1 in May's season (−2.4 sent, the figure now) and with g-2 in June's, started at
 * 99 kg, where −1.0 was sent before the latest weight: its figure is now −1.4.
 */
const TWO = withShare(withTyped(SHARED, 'start', 99, 3, JUNE), 'g-2', {
  season: JUNE,
  sent: -1.0,
  counts: -1.0,
});

const source = (file: string) => readFileSync(path.resolve(__dirname, '..', file), 'utf8');

describe('every group shared with, each by its own season', () => {
  it('sends to each group whose figure changed, against that group’s season', () => {
    const seasons: Seasons = { 'g-1': RUNNING, 'g-2': JUNE_RUNNING };
    const pending = pendingShares(TWO, seasons);
    expect(pending.map(([id]) => id)).toEqual(['g-2']);
    expect(pending[0]?.[1]).toBe(-1.4);
  });

  it('sends nothing for a group whose season is not known yet, or not running', () => {
    expect(pendingShares(TWO, { 'g-1': RUNNING })).toEqual([]);
    expect(pendingShares(TWO, { 'g-2': { state: 'ended', startsOn: JUNE } })).toEqual([]);
  });

  it('an update goes to the group named, never with start, one group at a time each', async () => {
    const run = ports(TWO);
    expect(await updateShare(run.port, 'g-2', JUNE_RUNNING)).toBe('sent');
    expect(run.puts).toEqual([expect.objectContaining({ groupId: 'g-2', start: false })]);
    expect(run.notes.map((note) => note.groupId)).toEqual(['g-2']);
  });
});

describe('a new season in one group', () => {
  it('ends that group’s share only', () => {
    const next = withSeasonsEnded(TWO, { 'g-1': { state: 'before', startsOn: JUNE } });
    expect(shareOf(next, 'g-1')).toBeNull();
    expect(shareOf(next, 'g-2')).not.toBeNull();
  });

  it('changes nothing while the season is the share’s, or not known', () => {
    expect(withSeasonsEnded(TWO, { 'g-1': RUNNING, 'g-2': JUNE_RUNNING })).toBe(TWO);
    expect(withSeasonsEnded(TWO, {})).toBe(TWO);
  });

  it('never while a stop for the group is in hand: the stop wins', () => {
    const seasons: Seasons = { 'g-1': { state: 'before', startsOn: JUNE } };
    expect(withSeasonsEnded(TWO, seasons, (id) => id === 'g-1')).toBe(TWO);
  });
});

describe('the app’s wiring', () => {
  const wiring = source('use-weight-share.ts');

  it('is the group on screen’s, from its list of groups, never a loose read of me', () => {
    expect(wiring).toContain('useMyGroups()');
    expect(wiring).toContain('groupsOf(me)');
    expect(wiring).not.toContain('me?.group?.id');
  });

  it('writes the answer into that group’s cached switches and reads only its boards again', () => {
    expect(wiring).toContain('queryKeys.sharing(groupId)');
    expect(wiring).toContain('queryKeys.boards(groupId)');
  });

  it('reads each shared group’s season from its own Today', () => {
    expect(wiring).toMatch(/queryKey: queryKeys\.today\(id\)/);
    expect(wiring).toMatch(/scopedClient\(client, \{ id, send \}\)/);
  });

  it('names the group on the choice and the sheet with several', () => {
    expect(source('WeightChoice.tsx')).toContain('WEIGHT_SHARE_COPY.forGroup(group.groupName)');
    expect(source('ShareSheet.tsx')).toContain('WEIGHT_SHARE_COPY.forGroup(props.group.groupName)');
  });
});
