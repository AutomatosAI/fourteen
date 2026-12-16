// The widget note made from answers the app already holds (US-308): Today (GET /v1/today), the
// boards for the crown and the group's name, all from the cache, so writing it asks the server
// for nothing. And what each widget shows from a note, worked out once here for Android's drawing
// (android-widgets.tsx) and held by tests; the iPhone's Swift (targets/widget/WeekView.swift) follows
// the same rules. Pure: no clock of its own, no store.

import { APP_NAME } from '../brand/strings';
import type { Boards } from '../boards/schemas';
import { localDateOf } from '../lib/local-day';
import type { LookId } from '../styles/tokens/types';
import type { Today } from '../today/schemas';
import { trainedCount } from '../today/week-view';
import { CROWN_NAMES_MOST, WIDGET_NAME_MOST, WIDGET_NOTE_VERSION, type WidgetNote } from './note';
import { fill, WIDGET_COPY } from './strings';

export type NoteInput = Readonly<{
  today: Today;
  /** The boards as the cache holds them, if it does: the crown comes from here. */
  boards: Boards | undefined;
  /** The group's name as the cache holds it; the app's name when it holds none. */
  groupName: string | null;
  look: LookId;
  /** When the phone read this Today from the server. */
  readAt: number;
}>;

const cut = (name: string) => name.trim().slice(0, WIDGET_NAME_MOST) || APP_NAME;

function crownOf(boards: Boards | undefined): WidgetNote['crown'] {
  if (boards === undefined) return null;
  return boards.people
    .filter((person) => person.holdsCrown)
    .slice(0, CROWN_NAMES_MOST)
    .map((person) => ({ name: cut(person.displayName), you: person.you }));
}

/** The note for this Today: only the fields note.ts allows, each from the server's answer. */
export function noteFrom(input: NoteInput): WidgetNote {
  const { today } = input;
  const week = today.week;
  return {
    v: WIDGET_NOTE_VERSION,
    day: localDateOf(new Date(input.readAt)),
    asOf: new Date(input.readAt).toISOString(),
    look: input.look,
    group: cut(input.groupName ?? APP_NAME),
    week: week === null ? null : { score: week.score, outOf: week.outOf },
    sessions: week === null ? null : { done: week.sessions.done, target: week.sessions.target },
    trainedToday: trainedCount(today.group.trainedToday),
    groupBars: {
      sessions: { done: today.group.sessions.done, target: today.group.sessions.target },
      dryDays: { done: today.group.dryDays.done, target: today.group.dryDays.target },
    },
    crown: crownOf(input.boards),
  };
}

export type WidgetBar = Readonly<{ label: string; value: string; done: number; target: number }>;

/** What "Your week" draws: "Open Fourteen", or the note's lines. */
export type WeekWidgetView =
  | Readonly<{ kind: 'open'; line: string; a11y: string }>
  | Readonly<{
      kind: 'week';
      group: string;
      score: string | null;
      sessions: string | null;
      trained: string;
      asOf: string;
      /** Null when the phone has not read the boards: nothing is said about the crown. */
      crown: string | null;
      bars: readonly WidgetBar[];
      a11y: string;
    }>;

const OPEN: WeekWidgetView = Object.freeze({
  kind: 'open',
  line: WIDGET_COPY.openApp,
  a11y: WIDGET_COPY.openA11y,
});

const pad = (value: number) => String(value).padStart(2, '0');

/** The phone's own clock, as "18:04". */
export function clockOf(moment: Date): string {
  return `${pad(moment.getHours())}:${pad(moment.getMinutes())}`;
}

/** True once the phone's day is later than the day the note is for. */
export function isStale(note: WidgetNote, now: Date): boolean {
  return localDateOf(now) > note.day;
}

function crownLine(crown: WidgetNote['crown']): string | null {
  if (crown === null) return null;
  if (crown.length === 0) return WIDGET_COPY.noCrown;
  const names = crown.map((holder) => (holder.you ? WIDGET_COPY.crownYou : holder.name));
  return fill(WIDGET_COPY.crown, names.join(WIDGET_COPY.crownJoin));
}

function barsOf(note: WidgetNote): readonly WidgetBar[] {
  const { sessions, dryDays } = note.groupBars;
  return [
    { label: WIDGET_COPY.groupSessions, ...sessions },
    { label: WIDGET_COPY.groupDryDays, ...dryDays },
  ].map((bar) => ({ ...bar, value: fill(WIDGET_COPY.bar, bar.done, bar.target) }));
}

function a11yOf(
  note: WidgetNote,
  lines: Omit<Extract<WeekWidgetView, { kind: 'week' }>, 'kind' | 'a11y'>,
) {
  if (lines.score === null) {
    return fill(WIDGET_COPY.noWeekA11y, note.group, lines.trained, lines.asOf);
  }
  return fill(
    WIDGET_COPY.weekA11y,
    note.group,
    lines.score,
    lines.sessions ?? '',
    lines.trained,
    lines.asOf,
  );
}

/** "Your week" for a note (or none) at this moment: on a later day, "Open Fourteen". */
export function weekWidgetView(note: WidgetNote | null, now: Date): WeekWidgetView {
  if (note === null || isStale(note, now)) return OPEN;
  const lines = {
    group: note.group,
    score: note.week === null ? null : fill(WIDGET_COPY.score, note.week.score, note.week.outOf),
    sessions:
      note.sessions === null
        ? null
        : fill(WIDGET_COPY.sessions, note.sessions.done, note.sessions.target),
    trained: fill(WIDGET_COPY.trained, note.trainedToday),
    asOf: fill(WIDGET_COPY.asOf, clockOf(new Date(note.asOf))),
    crown: crownLine(note.crown),
    bars: barsOf(note),
  };
  return { kind: 'week', ...lines, a11y: a11yOf(note, lines) };
}
