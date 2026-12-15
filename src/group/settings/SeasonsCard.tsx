// Group settings' seasons (PRD-002 US-201), the owner's only: "Start a warm-up now" while the
// group's only season is still to come, "Next season" (shown with its dates once there is one, or
// to add one when it can be), and "Change the dates" of the season that has not started. What is
// offered comes from season-actions.ts; each row opens its sheet. A member sees none of it.

import CalendarPlus from 'lucide-react-native/icons/calendar-plus';
import CalendarRange from 'lucide-react-native/icons/calendar-range';
import Sunrise from 'lucide-react-native/icons/sunrise';
import { useState } from 'react';

import { Card, ListRow } from '../../ui';
import type { Group } from '../schemas';
import { seasonLabel, type SeasonDates } from '../season';
import { seasonActionsOf } from '../season-actions';
import { SEASON_ACTIONS_COPY } from '../strings';
import { WarmUpSheet } from '../WarmUpSheet';
import { SeasonDatesSheet, type DatesEditing } from './SeasonDatesSheet';

export type SeasonsCardProps = Readonly<{ group: Group; today: string }>;

type NextRowProps = Readonly<{
  next: SeasonDates | null;
  addNextFrom: string | null;
  onAdd: (firstFree: string) => void;
}>;

function NextSeasonRow({ next, addNextFrom, onAdd }: NextRowProps) {
  if (next !== null)
    return (
      <ListRow title={SEASON_ACTIONS_COPY.next} summary={seasonLabel(next)} icon={CalendarRange} />
    );
  if (addNextFrom === null) return null;
  return (
    <ListRow
      title={SEASON_ACTIONS_COPY.next}
      summary={SEASON_ACTIONS_COPY.addNext}
      icon={CalendarPlus}
      accessibilityHint={SEASON_ACTIONS_COPY.opensHint}
      onPress={() => onAdd(addNextFrom)}
    />
  );
}

export function SeasonsCard({ group, today }: SeasonsCardProps) {
  const [warmUp, setWarmUp] = useState<SeasonDates | null>(null);
  const [editing, setEditing] = useState<DatesEditing | null>(null);
  const actions = seasonActionsOf(group, today);
  const { change, addNextFrom } = actions;
  const next = group.nextSeason ?? null;
  const nothing =
    actions.warmUp === null && addNextFrom === null && change === null && next === null;
  if (nothing || group.role !== 'owner') return null;
  return (
    <Card header={{ label: SEASON_ACTIONS_COPY.card }} padding="space2">
      {actions.warmUp === null ? null : (
        <ListRow
          title={SEASON_ACTIONS_COPY.warmUp}
          summary={SEASON_ACTIONS_COPY.warmUpSummary(seasonLabel(actions.warmUp))}
          icon={Sunrise}
          accessibilityHint={SEASON_ACTIONS_COPY.opensHint}
          onPress={() => setWarmUp(actions.warmUp)}
        />
      )}
      <NextSeasonRow
        next={next}
        addNextFrom={addNextFrom}
        onAdd={(firstFree) => setEditing({ kind: 'next', firstFree })}
      />
      {change === null ? null : (
        <ListRow
          title={SEASON_ACTIONS_COPY.changeDates}
          summary={seasonLabel(change.dates)}
          icon={CalendarRange}
          accessibilityHint={SEASON_ACTIONS_COPY.opensHint}
          onPress={() =>
            setEditing({ kind: 'change', seasonId: change.seasonId, firstFree: change.firstFree })
          }
        />
      )}
      <WarmUpSheet dates={warmUp} onClose={() => setWarmUp(null)} />
      <SeasonDatesSheet editing={editing} today={today} onClose={() => setEditing(null)} />
    </Card>
  );
}
