// The note's figures (docs/watch-link.md, `note`), from answers the app already holds: Today, the
// boards and the group on screen, as the home-screen widgets' note is made (src/widgets/build.ts).
// This is where it is decided which of the person's figures go to their wrist, and each is named here:
// nothing is copied whole. Of another member there is a place, an initial, a score and the crown, and
// only of those on the score board, which leaves out anyone who does not share. The question about dry
// days is a day or nothing: no answer crosses, and nothing says why there is no question. Pure.

import type { Boards } from '../boards/schemas';
import { localDateOf } from '../lib/local-day';
import type { LookId } from '../styles/tokens/types';
import type { Waiting } from '../today/dry-card';
import type { Today } from '../today/schemas';
import { trainedCount } from '../today/week-view';
import type { Answered, Figures } from './kept';
import { initialToSend } from './messages-bodies';

export type NoteInput = Readonly<{
  today: Today;
  /** The boards as the phone holds them, if it does: the table comes from here. */
  boards: Boards | undefined;
  group: Readonly<{ id: string; name: string }>;
  look: LookId;
  /** When the phone read this Today from the server. */
  readAt: number;
  /** The voice is on in the player (voice.ts). */
  voice: boolean;
}>;

/** The members on the week's score board, in its order. */
function tableOf(boards: Boards | undefined): Figures['table'] {
  if (boards === undefined) return [];
  return boards.boards.week.score.flatMap((row) => {
    const person = boards.people.find((each) => each.memberId === row.memberId);
    if (person === undefined) return [];
    return [
      {
        place: row.rank,
        initial: initialToSend(person.displayName),
        score: row.value,
        you: person.you,
        crown: person.holdsCrown,
      },
    ];
  });
}

/** The day "Dry today?" asks about; null when there is nothing to ask. */
function askDryOf({ season, dry }: Today): string | null {
  const asks = dry.doing && season.state === 'running' && dry.today !== null;
  return asks && dry.today?.answer === null ? dry.today.date : null;
}

export function figuresOf(input: NoteInput): Figures {
  const { today, boards, group, look, readAt, voice } = input;
  const week = today.week;
  return {
    day: localDateOf(new Date(readAt)),
    look,
    group: { id: group.id, name: group.name },
    week: week === null ? null : { score: week.score, outOf: week.outOf },
    sessions: week === null ? null : { done: week.sessions.done, target: week.sessions.target },
    trainedToday: trainedCount(today.group.trainedToday),
    askDry: askDryOf(today),
    voice,
    table: tableOf(boards),
  };
}

/** When the server had each day's answer: an answer from the watch given before that is not used. */
export function answeredOf({ dry }: Today): readonly Answered[] {
  return [dry.today, dry.yesterday].flatMap((day) =>
    day === null || day.answeredAt === null
      ? []
      : [{ day: day.date, at: Date.parse(day.answeredAt) }],
  );
}

/** An answer waiting on the phone is an answer: the question goes before the server has it. */
export function withoutAnswered(figures: Figures, waiting: readonly Waiting[]): Figures {
  const { askDry } = figures;
  return waiting.some((each) => each.date === askDry) ? { ...figures, askDry: null } : figures;
}
