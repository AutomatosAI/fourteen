// Somebody else's colour on a chart in the look on screen (seen-on.ts): their disc's fill, drawn
// towards the ink where a card would hide it.

import { useRoles, useTokens } from '../styles/theme';
import { avatarRole } from '../ui/avatar-fill';
import { seenOn } from './seen-on';

/** Names to colours, for the rivals on a card in the look on screen. */
export function useRivalColour(): (name: string) => string {
  const roles = useRoles();
  const { colours } = useTokens();
  return (name) => seenOn(roles[avatarRole(name)], colours.foreground, colours.card);
}
