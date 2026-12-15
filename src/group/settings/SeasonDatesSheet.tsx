// The owner's dates sheet in Group settings (PRD-002 US-201): the next season, or new dates for a
// season that has not started, with the same choices as Start a group (SeasonPicker.tsx) from the
// first day free. Save sends POST /v1/groups/current/seasons or PUT …/seasons/{id}/dates; a
// refusal keeps the sheet open and says why.

import { useState } from 'react';
import { View } from 'react-native';

import { useTokens } from '../../styles/theme';
import { Button, Sheet, Text, useAnnounce } from '../../ui';
import { refusalWords } from '../refusals';
import { SeasonPicker } from '../SeasonPicker';
import { FIRST_PICK, pickedDates, startChoices, type SeasonPick } from '../season-choices';
import { SEASON_ACTIONS_COPY } from '../strings';
import { useAddSeason, useMoveSeason } from '../use-group';

const TITLE_LEVEL = 3;
const NOTE_LEVEL = 4;

/** What the sheet is for: the next season from a day, or new dates for a season by its id. */
export type DatesEditing =
  | Readonly<{ kind: 'next'; firstFree: string }>
  | Readonly<{ kind: 'change'; seasonId: string; firstFree: string }>;

type BodyProps = Readonly<{ editing: DatesEditing; today: string; onClose: () => void }>;

/** The one mutation the sheet sends, whichever it is for. */
function useSave(editing: DatesEditing) {
  const add = useAddSeason();
  const move = useMoveSeason();
  const sending = editing.kind === 'next' ? add : move;
  const save = (dates: Parameters<typeof add.mutate>[0], onDone: () => void) => {
    if (editing.kind === 'next') add.mutate(dates, { onSuccess: onDone });
    else move.mutate({ seasonId: editing.seasonId, dates }, { onSuccess: onDone });
  };
  return { save, busy: sending.isPending, error: sending.isError ? sending.error : null };
}

function DatesBody({ editing, today, onClose }: BodyProps) {
  const { spacing } = useTokens();
  const starts = startChoices(today, editing.firstFree);
  const [pick, setPick] = useState<SeasonPick>(FIRST_PICK);
  const { save, busy, error } = useSave(editing);
  const problem = error === null ? null : refusalWords(error);
  useAnnounce(problem ?? undefined);
  const dates = pickedDates(pick, starts);
  const next = editing.kind === 'next';
  return (
    <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
      <Text variant="title" level={TITLE_LEVEL} accessibilityRole="header">
        {next ? SEASON_ACTIONS_COPY.nextTitle : SEASON_ACTIONS_COPY.changeTitle}
      </Text>
      <SeasonPicker starts={starts} today={today} pick={pick} onPick={setPick} disabled={busy} />
      {problem === null ? null : (
        <Text level={NOTE_LEVEL} tone="danger" accessibilityLiveRegion="polite">
          {problem}
        </Text>
      )}
      <Button
        label={next ? SEASON_ACTIONS_COPY.add : SEASON_ACTIONS_COPY.saveDates}
        onPress={() => {
          if (dates !== null) save(dates, onClose);
        }}
        busy={busy}
        disabled={dates === null}
        fullWidth
      />
      <Button label={SEASON_ACTIONS_COPY.notNow} variant="ghost" onPress={onClose} fullWidth />
    </View>
  );
}

export type SeasonDatesSheetProps = Readonly<{
  editing: DatesEditing | null;
  today: string;
  onClose: () => void;
}>;

export function SeasonDatesSheet({ editing, today, onClose }: SeasonDatesSheetProps) {
  return (
    <Sheet visible={editing !== null} onClose={onClose}>
      {editing === null ? null : (
        <DatesBody
          key={`${editing.kind}-${editing.firstFree}`}
          editing={editing}
          today={today}
          onClose={onClose}
        />
      )}
    </Sheet>
  );
}
