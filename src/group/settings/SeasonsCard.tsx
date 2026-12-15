// Group settings' seasons (PRD-002 US-201). For the owner: "Start a warm-up now" while no season
// runs before the one to come (also once an earlier warm-up has ended), "Next season" (shown with
// its dates once there is one, or to add one when it can be), and "Change the dates" of the season
// that has not started. For everyone, while a season runs and another is to come: that season's
// own targets and forfeit, "From 1 January" (NextSeasonTerms.tsx; the owner's rows open the edit
// sheets). What is offered comes from season-actions.ts, worked out again on every render from the
// group and its date: a sheet open when a refusal reads them again shows the dates as they now are,
// and closes once what it was for is no longer offered.

import CalendarPlus from 'lucide-react-native/icons/calendar-plus';
import CalendarRange from 'lucide-react-native/icons/calendar-range';
import Sunrise from 'lucide-react-native/icons/sunrise';
import { useEffect, useState } from 'react';

import { Card, ListRow } from '../../ui';
import type { Group } from '../schemas';
import { seasonLabel, type SeasonDates } from '../season';
import {
  datesEditingOf,
  nextTermsOf,
  seasonActionsOf,
  stillOffered,
  type OpenSheet,
  type SeasonActions,
} from '../season-actions';
import { SEASON_ACTIONS_COPY } from '../strings';
import { WarmUpSheet } from '../WarmUpSheet';
import type { Editing } from './EditSheets';
import { NextSeasonTerms } from './NextSeasonTerms';
import { SeasonDatesSheet } from './SeasonDatesSheet';

export type SeasonsCardProps = Readonly<{
  group: Group;
  today: string;
  /** Opens the edit sheet for the next season's targets or forfeit. */
  onEdit: (editing: Editing) => void;
}>;

type NextRowProps = Readonly<{ next: SeasonDates | null; canAdd: boolean; onAdd: () => void }>;

function NextSeasonRow({ next, canAdd, onAdd }: NextRowProps) {
  if (next !== null) {
    return (
      <ListRow title={SEASON_ACTIONS_COPY.next} summary={seasonLabel(next)} icon={CalendarRange} />
    );
  }
  if (!canAdd) return null;
  return (
    <ListRow
      title={SEASON_ACTIONS_COPY.next}
      summary={SEASON_ACTIONS_COPY.addNext}
      icon={CalendarPlus}
      accessibilityHint={SEASON_ACTIONS_COPY.opensHint}
      onPress={onAdd}
    />
  );
}

function OwnerRows({
  group,
  actions,
  onOpen,
}: Readonly<{ group: Group; actions: SeasonActions; onOpen: (open: OpenSheet) => void }>) {
  const { warmUp, change, addNextFrom } = actions;
  return (
    <>
      {warmUp === null ? null : (
        <ListRow
          title={SEASON_ACTIONS_COPY.warmUp}
          summary={SEASON_ACTIONS_COPY.warmUpSummary(seasonLabel(warmUp))}
          icon={Sunrise}
          accessibilityHint={SEASON_ACTIONS_COPY.opensHint}
          onPress={() => onOpen('warmUp')}
        />
      )}
      <NextSeasonRow
        next={group.nextSeason ?? null}
        canAdd={addNextFrom !== null}
        onAdd={() => onOpen('next')}
      />
      {change === null ? null : (
        <ListRow
          title={SEASON_ACTIONS_COPY.changeDates}
          summary={seasonLabel(change.dates)}
          icon={CalendarRange}
          accessibilityHint={SEASON_ACTIONS_COPY.opensHint}
          onPress={() => onOpen('change')}
        />
      )}
    </>
  );
}

export function SeasonsCard({ group, today, onEdit }: SeasonsCardProps) {
  const [open, setOpen] = useState<OpenSheet | null>(null);
  const actions = seasonActionsOf(group, today);
  const offered = stillOffered(open, actions);
  useEffect(() => {
    if (!offered) setOpen(null);
  }, [offered]);
  const owner = group.role === 'owner';
  const hasTerms = nextTermsOf(group) !== null;
  const ownerHasRows =
    owner &&
    (actions.warmUp !== null ||
      actions.addNextFrom !== null ||
      actions.change !== null ||
      !!group.nextSeason);
  if (!ownerHasRows && !hasTerms) return null;
  const close = () => setOpen(null);
  return (
    <Card header={{ label: SEASON_ACTIONS_COPY.card }} padding="space2">
      {owner ? <OwnerRows group={group} actions={actions} onOpen={setOpen} /> : null}
      <NextSeasonTerms group={group} onEdit={onEdit} />
      {owner ? (
        <>
          <WarmUpSheet open={open === 'warmUp'} dates={actions.warmUp} onClose={close} />
          <SeasonDatesSheet editing={datesEditingOf(open, actions)} today={today} onClose={close} />
        </>
      ) : null}
    </Card>
  );
}
