// Which footer the join step shows (US-104; frame C-05 Join): Find the group until a group that is
// not full has been found for the code being looked at; then Join it, or a new name when the join
// of that same code was refused because the name is taken (409 name_taken). A refusal is the
// footer's only for the code it was made for: once the code is edited, or another group is found,
// the old refusal (its words, the rename step) does not follow the person. Pure.

import { refusalCode } from './refusals';

export type JoinFooterKind = 'find' | 'join' | 'rename';

export type JoinFooterInput = Readonly<{
  /** The code the preview is for; null until Find the group. */
  looked: string | null;
  /** A group was found for it and is not full. */
  found: boolean;
  /** The last join's refusal and the code it was for; null when none. */
  refused: Readonly<{ code: string | undefined; error: unknown }> | null;
}>;

export type JoinFooterView = Readonly<{
  kind: JoinFooterKind;
  /** The refusal to say above the button: only one made for the code being looked at. */
  error: unknown;
}>;

export function joinFooter({ looked, found, refused }: JoinFooterInput): JoinFooterView {
  const own = refused !== null && looked !== null && refused.code === looked ? refused : null;
  const error: unknown = own === null ? undefined : own.error;
  if (!found || looked === null) return { kind: 'find', error };
  return { kind: refusalCode(error) === 'name_taken' ? 'rename' : 'join', error };
}
