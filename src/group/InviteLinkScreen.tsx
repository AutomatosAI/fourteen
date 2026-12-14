// An invite link the phone handed over (routes /invite/{code}, from outside-links.ts): the code is
// kept (pending-invite.ts) and the person goes home, where the gates take them through sign-up,
// consent and their name, and then to Join, which offers it. A code that cannot be one goes to
// That link goes nowhere (the decision is invite-link.ts). Nothing is drawn: the code is kept while rendering, before the redirect
// runs, because a redirect's effect would run before this screen's own.

import { Redirect } from 'expo-router';
import { useState } from 'react';

import { keepInvite } from '../navigation/pending-invite';
import { inviteLinkMove } from './invite-link';

export function InviteLinkScreen({ code }: { readonly code: string }) {
  const [move] = useState(() => {
    const decided = inviteLinkMove(code);
    if (decided.kind === 'keep') keepInvite(decided.code);
    return decided;
  });
  return <Redirect href={move.href} />;
}
