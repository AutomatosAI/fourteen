// "Tell the group when I start a workout" in What the group sees (PRD-004 US-413): one switch for the
// group on screen, off until the person turns it on, because it sends something new. Turning it on
// needs the wording that names it, shown first to a person without it (src/consent/MoreFirst.tsx);
// turning it off never does. It is drawn only by a server that names the switch.

import { isMoreRefusal, MoreFirstSheet, useMoreFirst } from '../consent/MoreFirst';
import { useMe } from '../onboarding/use-me';
import { TELL_ON_START_COPY } from '../training-now/strings';
import { Card, SwitchRow } from '../ui';
import type { Sharing } from './schemas';
import { useSaveTellOnStart } from './use-sharing';

export function TellOnStart({ sharing }: { readonly sharing: Sharing }) {
  const name = useMe().data?.displayName ?? null;
  const more = useMoreFirst();
  const save = useSaveTellOnStart();
  if (sharing.tellOnStart === undefined) return null;
  const turnOn = () =>
    save.mutate(
      { sharing, on: true },
      { onError: (error) => (isMoreRefusal(error) ? more.ask(turnOn) : undefined) },
    );
  return (
    <Card>
      <SwitchRow
        title={TELL_ON_START_COPY.title}
        detail={TELL_ON_START_COPY.detail(name)}
        note={sharing.checkIns ? null : TELL_ON_START_COPY.needsCheckIns}
        value={sharing.tellOnStart}
        disabled={save.isPending}
        onChange={(on) => (on ? more.first(turnOn) : save.mutate({ sharing, on: false }))}
      />
      <MoreFirstSheet more={more} />
    </Card>
  );
}
