// What an invite link the phone handed over does (routes /invite/{code}): a code that can be one is
// kept, in capitals, and the person goes home, where the gates take them on to Join; anything else
// goes to That link goes nowhere. Pure: InviteLinkScreen.tsx only applies it.

import { routes } from '../navigation/routes';
import { isInviteCode, normaliseCode } from './invite-code';

export type InviteLinkMove =
  | Readonly<{ kind: 'keep'; code: string; href: string }>
  | Readonly<{ kind: 'nowhere'; href: string }>;

export function inviteLinkMove(code: string): InviteLinkMove {
  const normal = normaliseCode(code);
  return isInviteCode(normal)
    ? Object.freeze({ kind: 'keep', code: normal, href: routes.home })
    : Object.freeze({ kind: 'nowhere', href: routes.linkNowhere });
}
