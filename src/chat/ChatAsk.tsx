// The app's one ask for notifications, in the group chat too (US-108, US-116; app standard 7.3):
// the same card and words as Today's (src/reminders/ReminderAskCard.tsx), on the same ask memory,
// so a person is never asked twice. It shows once the person has posted in this launch, while the
// phone has never been asked, as the ask policy allows (offerChatAsk); "Not now" is a decline in
// that memory, as on Today. Before the season Today never asks, so a group already chatting hears
// it here.

import { useEffect, useState } from 'react';

import { ReminderAskCard } from '../reminders/ReminderAskCard';
import { dryQuestionToday, offerChatAsk } from '../reminders/schedule';
import { usePermission, useReminderSettings } from '../reminders/use-reminder';
import { useToday } from '../today/use-today';

export function ChatAsk({ posted }: { readonly posted: boolean }) {
  const settings = useReminderSettings();
  const { permission, ask } = usePermission();
  const today = useToday().data;
  // the words for which the ask is today, as on Today: the reminder's only on a day with the
  // dry question for a person doing the dry days, the group's pushes alone otherwise
  const doingDry = today !== undefined && today.dry.doing && dryQuestionToday(today);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => setNow(Date.now()), [posted, settings]);
  const offered =
    permission !== null && offerChatAsk({ posted, permission, ask: settings.ask, now });
  if (!offered) return null;
  return <ReminderAskCard onTurnOn={() => void ask()} doingDry={doingDry} />;
}
