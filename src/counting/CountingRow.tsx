// "Count me in Fourteen's totals" in Settings' Privacy section (PRD-004 US-417): the switch with one
// line on what is counted, on until the person turns it off. Nothing is drawn by a server that
// does not count, or before the person is read (counting.ts).

import { useMe } from '../onboarding/use-me';
import { SwitchRow } from '../ui';
import { countingRow } from './counting';
import { COUNTING_COPY } from './strings';
import { useSaveCounting } from './use-counting';

export function CountingRow() {
  const view = countingRow(useMe().data);
  const save = useSaveCounting();
  if (view === null) return null;
  return (
    <SwitchRow
      title={COUNTING_COPY.title}
      detail={COUNTING_COPY.detail}
      note={view.note}
      value={view.on}
      onChange={(on) => save.mutate(on)}
    />
  );
}
