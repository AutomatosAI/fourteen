// The report sheet's states (US-120), as a pure reducer: a reason picked from the five, an optional
// note of at most 500 characters (counted as it is typed), then Send. 201 and 200 both end in
// thanks; a 429 says to try again later; any other failure keeps the sheet and everything typed,
// with words for what went wrong, and Send can be pressed again. Pure.

import { isApiError, userMessage } from '../api/errors';
import { NOTE_MOST, type ReportReason } from './schemas';
import { REPORT_COPY, REPORT_REFUSALS } from './strings';

export type ReportPhase = 'editing' | 'sending' | 'sent' | 'limited' | 'failed';

export type ReportSheetState = Readonly<{
  reason: ReportReason | null;
  note: string;
  phase: ReportPhase;
  /** What to tell the person after a failure; null otherwise. */
  problem: string | null;
}>;

export type ReportSheetEvent =
  | Readonly<{ type: 'pick'; reason: ReportReason }>
  | Readonly<{ type: 'type'; note: string }>
  | Readonly<{ type: 'send' }>
  | Readonly<{ type: 'sent' }>
  | Readonly<{ type: 'refused'; error: unknown }>;

export const REPORT_SHEET_FIRST: ReportSheetState = Object.freeze({
  reason: null,
  note: '',
  phase: 'editing',
  problem: null,
});

const WORDS: Readonly<Record<string, string>> = Object.freeze({
  item_not_found: REPORT_REFUSALS.itemNotFound,
  no_group: REPORT_REFUSALS.noGroup,
});

/** The note as typed, cut at the most it may be. */
export function cutNote(note: string): string {
  return note.length > NOTE_MOST ? note.slice(0, NOTE_MOST) : note;
}

/** "12 of 500". */
export function noteCount(note: string): string {
  return REPORT_COPY.noteCount(note.length, NOTE_MOST);
}

/** Send is open once a reason is picked, while nothing is on its way and nothing is done. */
export function canSend(state: ReportSheetState): boolean {
  return state.reason !== null && state.phase !== 'sending' && state.phase !== 'sent';
}

/** A refusal's words: a limit says try later; a named code its own; else the taxonomy's. */
export function refusalOf(error: unknown): Pick<ReportSheetState, 'phase' | 'problem'> {
  if (isApiError(error) && error.kind === 'limit') {
    return { phase: 'limited', problem: REPORT_COPY.limited };
  }
  const code = isApiError(error) ? error.code : undefined;
  return { phase: 'failed', problem: (code !== undefined && WORDS[code]) || userMessage(error) };
}

const editable = (state: ReportSheetState) => state.phase !== 'sending' && state.phase !== 'sent';

/** A pick or a change of the note, while the sheet can still be changed. */
function edited(state: ReportSheetState, change: Partial<ReportSheetState>): ReportSheetState {
  return editable(state) ? { ...state, ...change } : state;
}

/** An answer to the send: counted only while it is on its way. */
function answered(state: ReportSheetState, change: Partial<ReportSheetState>): ReportSheetState {
  return state.phase === 'sending' ? { ...state, ...change } : state;
}

export function reportSheet(state: ReportSheetState, event: ReportSheetEvent): ReportSheetState {
  switch (event.type) {
    case 'pick':
      return edited(state, { reason: event.reason });
    case 'type':
      return edited(state, { note: cutNote(event.note) });
    case 'send':
      return canSend(state) ? { ...state, phase: 'sending', problem: null } : state;
    case 'sent':
      return answered(state, { phase: 'sent', problem: null });
    case 'refused':
      return answered(state, refusalOf(event.error));
  }
}
