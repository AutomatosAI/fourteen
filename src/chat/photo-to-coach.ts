// Where a group post's photo goes (US-209): on the message to a coach named in it while the server
// lets Chef read pictures (capabilities.chefPhotos), else as the server's own photo line with the
// words as its caption, which no coach sees. Pure.

import type { Mention } from './schemas';

/** True when the picture rides the message to a coach: Chef reads pictures, and a coach is named. */
export function goesToCoach(mentions: readonly Mention[], chefPhotos: boolean): boolean {
  return chefPhotos && mentions.some((mention) => mention.type === 'coach');
}
