// The season's end (C-20; US-111), from the boards' `end`: the final table, the crowns of the
// season, who owes the forfeit, and the two bars, met or not, as the server says. The app names who
// owes it and handles no money; it never works out a shortfall or a total (R6). Pure.

import { isWholeMonth, longDate, monthName } from '../lib/calendar';
import { listInWords } from '../lib/words';
import { crownWords } from './board-view';
import type { BoardPerson, Boards, Crown, End } from './schemas';
import { SEASON_END_COPY } from './strings';

type Season = Boards['season'];

export function endTitle(season: Season): string {
  return isWholeMonth(season)
    ? SEASON_END_COPY.doneMonth(monthName(season.startsOn))
    : SEASON_END_COPY.doneSeason;
}

export function endsOnLine(season: Season): string {
  return SEASON_END_COPY.endsOn(longDate(season.endsOn));
}

export function finalTableLine(season: Season): string {
  return isWholeMonth(season)
    ? SEASON_END_COPY.finalTableMonth(monthName(season.startsOn))
    : SEASON_END_COPY.finalTable;
}

export function crownsTitle(season: Season): string {
  return isWholeMonth(season)
    ? SEASON_END_COPY.crownsInMonth(monthName(season.startsOn))
    : SEASON_END_COPY.crowns;
}

const nameOf = (person: BoardPerson) => (person.you ? SEASON_END_COPY.you : person.displayName);

/** The names for a sentence: "You" only at its start, "you" after ("Bob and you"). */
function namesOf(boards: Boards, memberIds: readonly string[]): readonly string[] {
  const names = memberIds.flatMap((memberId) => {
    const person = boards.people.find((each) => each.memberId === memberId);
    return person === undefined ? [] : [nameOf(person)];
  });
  return names.map((name, index) =>
    index > 0 && name === SEASON_END_COPY.you ? SEASON_END_COPY.youAfter : name,
  );
}

/** "Week 5: Bob and Tom, 13 each", for each final week's crown, oldest first. */
export function crownLines(boards: Boards): readonly string[] {
  return boards.crowns.map((crown: Crown) =>
    SEASON_END_COPY.crownLine(
      crown.week,
      listInWords(namesOf(boards, crown.holders)),
      crown.score,
      crown.holders.length > 1,
    ),
  );
}

export type CrownHolder = Readonly<{ memberId: string; name: string; words: string }>;

/** The people with a crown, in the final table's order, each with their crowns in words. */
export function crownHolders(boards: Boards): readonly CrownHolder[] {
  return boards.boards.season.score.flatMap((entry) => {
    const person = boards.people.find((each) => each.memberId === entry.memberId);
    const words = person === undefined ? null : crownWords(person.crowns);
    return person === undefined || words === null
      ? []
      : [{ memberId: person.memberId, name: nameOf(person), words }];
  });
}

/** "Mick owes the forfeit."; "Mick and Tom owe the forfeit."; with no forfeit, "Last place: Mick.". */
export function owesLine(boards: Boards, end: End): string | null {
  const names = namesOf(boards, end.lastPlace);
  if (names.length === 0) return null;
  const words = listInWords(names);
  if (end.forfeit === null) return SEASON_END_COPY.lastPlace(words);
  const plural = names.length > 1 || names[0] === SEASON_END_COPY.you;
  return plural ? SEASON_END_COPY.owe(words) : SEASON_END_COPY.owes(words);
}

/** "Target met" or "Target not met", as the server's `met` says. */
export function metWords(met: boolean): string {
  return met ? SEASON_END_COPY.met : SEASON_END_COPY.notMet;
}
