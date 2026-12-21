// Reporting (US-120): both bodies the contract names, sent as written, and the report sheet's
// states: a reason first, a note cut at 500, 201 and 200 both thanks, 429 try later, any other
// failure keeps the sheet and what was typed.

import { describe, expect, it } from 'vitest';

import { ApiError } from '../../api/errors';
import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { reportBody, sendReport } from '../api';
import { NOTE_MOST, REPORT_REASONS } from '../schemas';
import {
  canSend,
  cutNote,
  noteCount,
  REPORT_SHEET_FIRST,
  reportSheet,
  type ReportSheetEvent,
  type ReportSheetState,
} from '../sheet';
import { REASON_WORDS, REPORT_COPY, REPORT_REFUSALS } from '../strings';

const ITEM = { kind: 'item', itemId: 'i-1' } as const;
const REPLY = { kind: 'reply', coach: 'trainer', replyId: 'r-1' } as const;

describe('what a report sends', () => {
  it('an item in the group chat: itemId, reason and note', () => {
    expect(reportBody({ target: ITEM, reason: 'offensive', note: 'Not on.' })).toEqual({
      itemId: 'i-1',
      reason: 'offensive',
      note: 'Not on.',
    });
  });

  it('a coach’s private reply: coach, replyId and reason, the note left out when empty', () => {
    expect(reportBody({ target: REPLY, reason: 'inaccurate', note: '  ' })).toEqual({
      coach: 'trainer',
      replyId: 'r-1',
      reason: 'inaccurate',
    });
  });

  it('a workout or a recipe: its id, as type book, or library when it is the library’s', () => {
    for (const kind of ['book', 'library'] as const) {
      const target = { kind, itemId: 'chef-lentil-soup' };
      expect(reportBody({ target, reason: 'inaccurate', note: '' })).toEqual({
        target: { type: kind, id: 'chef-lentil-soup' },
        reason: 'inaccurate',
      });
    }
  });

  it('a team’s name in the league: its own id in the league, as type team', () => {
    const target = { kind: 'team', teamId: 't-2' } as const;
    expect(reportBody({ target, reason: 'offensive', note: '' })).toEqual({
      target: { type: 'team', id: 't-2' },
      reason: 'offensive',
    });
  });

  it('201 and 200 both answer the report’s id', async () => {
    for (const status of [201, 200]) {
      const server = fakeServer({ 'POST /v1/reports': { status, body: { reportId: 'rep-1' } } });
      const answer = await sendReport(server.client, { target: ITEM, reason: 'other', note: '' });
      expect(answer).toEqual({ reportId: 'rep-1' });
      expect(server.bodies()).toEqual([{ itemId: 'i-1', reason: 'other' }]);
    }
  });

  it('has words a person would pick for each of the five reasons', () => {
    expect(REPORT_REASONS).toEqual(['harmful', 'offensive', 'inaccurate', 'privacy', 'other']);
    for (const reason of REPORT_REASONS) expect(REASON_WORDS[reason].length).toBeGreaterThan(0);
  });
});

const run = (events: readonly ReportSheetEvent[], from: ReportSheetState = REPORT_SHEET_FIRST) =>
  events.reduce(reportSheet, from);

describe('the report sheet', () => {
  it('opens Send only once a reason is picked', () => {
    expect(canSend(REPORT_SHEET_FIRST)).toBe(false);
    expect(run([{ type: 'send' }]).phase).toBe('editing');
    expect(canSend(run([{ type: 'pick', reason: 'harmful' }]))).toBe(true);
  });

  it('counts the note and cuts it at 500', () => {
    expect(noteCount('Not on.')).toBe('7 of 500');
    const long = 'x'.repeat(NOTE_MOST + 20);
    expect(cutNote(long)).toHaveLength(NOTE_MOST);
    expect(run([{ type: 'type', note: long }]).note).toHaveLength(NOTE_MOST);
  });

  it('sends, then thanks', () => {
    const sending = run([{ type: 'pick', reason: 'privacy' }, { type: 'send' }]);
    expect(sending.phase).toBe('sending');
    expect(canSend(sending)).toBe(false);
    expect(run([{ type: 'sent' }], sending).phase).toBe('sent');
    expect(REPORT_COPY.thanks).toBe('Thanks. We’ll look at it.');
  });

  it('a 429 says to try again later and keeps what was typed', () => {
    const sending = run([
      { type: 'pick', reason: 'privacy' },
      { type: 'type', note: 'My address.' },
      { type: 'send' },
    ]);
    const limited = run(
      [{ type: 'refused', error: new ApiError('limit', { status: 429, code: 'limit_reached' }) }],
      sending,
    );
    expect(limited).toMatchObject({
      phase: 'limited',
      reason: 'privacy',
      note: 'My address.',
      problem: REPORT_COPY.limited,
    });
  });

  it('any other failure keeps the sheet and what was typed, and Send can go again', () => {
    const sending = run([
      { type: 'pick', reason: 'harmful' },
      { type: 'type', note: 'Mean.' },
      { type: 'send' },
    ]);
    const failed = run([{ type: 'refused', error: new ApiError('network') }], sending);
    expect(failed).toMatchObject({ phase: 'failed', reason: 'harmful', note: 'Mean.' });
    expect(failed.problem).not.toBeNull();
    expect(canSend(failed)).toBe(true);
    expect(run([{ type: 'send' }], failed)).toMatchObject({ phase: 'sending', problem: null });
  });

  it('words a gone item, and no group, in their own words', async () => {
    const cases = [
      [refused(404, 'item_not_found'), REPORT_REFUSALS.itemNotFound],
      [refused(404, 'no_group'), REPORT_REFUSALS.noGroup],
    ] as const;
    for (const [answer, words] of cases) {
      const server = fakeServer({ 'POST /v1/reports': answer });
      const error = await sendReport(server.client, { target: ITEM, reason: 'other', note: '' })
        .then(() => null)
        .catch((caught: unknown) => caught);
      const sending = run([{ type: 'pick', reason: 'other' }, { type: 'send' }]);
      expect(run([{ type: 'refused', error }], sending).problem).toBe(words);
    }
  });

  it('changes nothing while sending or once sent, and ignores a stray answer', () => {
    const sending = run([{ type: 'pick', reason: 'other' }, { type: 'send' }]);
    expect(run([{ type: 'pick', reason: 'harmful' }], sending).reason).toBe('other');
    expect(run([{ type: 'type', note: 'x' }], sending).note).toBe('');
    const sent = run([{ type: 'sent' }], sending);
    expect(run([{ type: 'send' }], sent)).toBe(sent);
    expect(run([{ type: 'sent' }])).toBe(REPORT_SHEET_FIRST);
    expect(run([{ type: 'refused', error: null }])).toBe(REPORT_SHEET_FIRST);
  });
});
