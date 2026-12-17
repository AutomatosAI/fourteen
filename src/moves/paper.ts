// The ground a move's picture is drawn on (PRD-004 US-414). Many are dark line drawings with no
// ground of their own, unreadable on a dark look's card: the picture always lies on the look's
// lightest colour, the card by day and the ink by night. Pure.

import type { Tokens } from '../styles/tokens';

export function paperOf({ colours, scheme }: Pick<Tokens, 'colours' | 'scheme'>): string {
  return scheme === 'dark' ? colours.foreground : colours.card;
}
