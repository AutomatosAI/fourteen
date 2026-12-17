// The whole picture in words, for VoiceOver and TalkBack: it is one image, so its label says every
// figure on it and nothing that is not on it. Pure.

import { APP_NAME, POWERED_BY } from '../brand/strings';
import { CALENDAR_COPY } from '../lib/strings';
import type { WrappedCard } from './card';
import { PICTURE_COPY } from './strings';

const trainedDays = (days: readonly boolean[]): readonly string[] =>
  days.flatMap((trained, index) => (trained ? [CALENDAR_COPY.weekdays[index] ?? ''] : []));

export const titleOf = (card: WrappedCard): string =>
  card.finished ? PICTURE_COPY.finished : PICTURE_COPY.soFar;

export function pictureLabel(card: WrappedCard): string {
  const { score, sessions, dryDays, crown, race, group } = card;
  return PICTURE_COPY.label([
    titleOf(card),
    ...(score === null
      ? []
      : [`${PICTURE_COPY.score} ${PICTURE_COPY.of(score.score, score.outOf)}`]),
    ...(sessions === null
      ? []
      : [PICTURE_COPY.sessionsSay(sessions.count, trainedDays(sessions.days))]),
    ...(dryDays === null ? [] : [`${dryDays} ${PICTURE_COPY.dryDays(dryDays)}`]),
    ...(crown ? [PICTURE_COPY.crown] : []),
    ...(race === null ? [] : [PICTURE_COPY.raceSays(race)]),
    ...(group === null ? [] : [group]),
    APP_NAME,
    POWERED_BY,
  ]);
}
