// The owner's changes in Group settings (C-GS, PATCH /v1/groups/current): a target's number, or
// back to the one the server proposes; and the forfeit line, which may be left blank for none.
// Each is a sheet with its field, its words for a refusal, and Save.

import { useState } from 'react';
import { View } from 'react-native';

import { useTokens } from '../../styles/theme';
import { Button, Sheet, Text, TextField, useAnnounce } from '../../ui';
import {
  FORFEIT_MOST,
  forfeitProblem,
  forfeitToSend,
  forfeitWords,
  targetToSend,
} from '../group-view';
import { refusalWords } from '../refusals';
import type { Season } from '../schemas';
import { GROUP_EDIT_COPY, START_COPY } from '../strings';
import { useChangeGroup } from '../use-group';

const TITLE_LEVEL = 4;
const NOTE_LEVEL = 3;
const NUMBER_DIGITS = 4;

export type TargetName = 'sessions' | 'dryDays';
export type Editing =
  Readonly<{ kind: 'target'; target: TargetName }> | Readonly<{ kind: 'forfeit' }>;

function Note({ words }: { readonly words?: string }) {
  useAnnounce(words);
  if (!words) return null;
  return (
    <Text level={NOTE_LEVEL} tone="accent" accessibilityRole="alert">
      {words}
    </Text>
  );
}

type FormProps = { readonly season: Season; readonly onDone: () => void };

function TargetForm({ season, target, onDone }: FormProps & { readonly target: TargetName }) {
  const { spacing } = useTokens();
  const change = useChangeGroup();
  const [typed, setTyped] = useState(String(season.targets[target].value));
  const [problem, setProblem] = useState<string | undefined>();
  const send = (value: number | null) =>
    change.mutate({ targets: { [target]: value } }, { onSuccess: onDone });
  const save = () => {
    const value = targetToSend(typed);
    setProblem(value === null ? GROUP_EDIT_COPY.numberInvalid : undefined);
    if (value !== null) send(value);
  };
  const title =
    target === 'sessions' ? GROUP_EDIT_COPY.sessionsTitle : GROUP_EDIT_COPY.dryDaysTitle;
  return (
    <View style={{ gap: spacing.space4 }}>
      <Text variant="title" level={TITLE_LEVEL} accessibilityRole="header">
        {title}
      </Text>
      <TextField
        label={GROUP_EDIT_COPY.numberLabel}
        helper={GROUP_EDIT_COPY.numberHelper}
        error={problem}
        value={typed}
        onChangeText={setTyped}
        keyboardType="number-pad"
        maxLength={NUMBER_DIGITS}
        disabled={change.isPending}
      />
      <Note words={change.isError ? refusalWords(change.error) : undefined} />
      <Button label={GROUP_EDIT_COPY.save} onPress={save} busy={change.isPending} fullWidth />
      {season.targets[target].proposed ? null : (
        <Button
          label={GROUP_EDIT_COPY.useProposed}
          onPress={() => send(null)}
          variant="ghost"
          disabled={change.isPending}
          fullWidth
        />
      )}
    </View>
  );
}

function ForfeitForm({ season, onDone }: FormProps) {
  const { spacing } = useTokens();
  const change = useChangeGroup();
  const [typed, setTyped] = useState(season.forfeit ?? '');
  const problem = forfeitProblem(typed);
  const save = () => {
    if (problem === null) change.mutate({ forfeit: forfeitToSend(typed) }, { onSuccess: onDone });
  };
  return (
    <View style={{ gap: spacing.space4 }}>
      <Text variant="title" level={TITLE_LEVEL} accessibilityRole="header">
        {GROUP_EDIT_COPY.forfeitTitle}
      </Text>
      <TextField
        label={START_COPY.forfeitLabel}
        placeholder={START_COPY.forfeitPlaceholder}
        helper={GROUP_EDIT_COPY.forfeitHelper}
        error={forfeitWords(problem)}
        value={typed}
        onChangeText={setTyped}
        maxLength={FORFEIT_MOST * 2}
        disabled={change.isPending}
      />
      <Note words={change.isError ? refusalWords(change.error) : undefined} />
      <Button
        label={GROUP_EDIT_COPY.save}
        onPress={save}
        busy={change.isPending}
        disabled={problem !== null}
        fullWidth
      />
    </View>
  );
}

export type EditSheetProps = {
  readonly editing: Editing | null;
  readonly season: Season;
  readonly onClose: () => void;
};

/** One sheet for the owner's changes; each opening starts from what the server holds. */
export function EditSheet({ editing, season, onClose }: EditSheetProps) {
  return (
    <Sheet visible={editing !== null} onClose={onClose}>
      {editing?.kind === 'target' ? (
        <TargetForm key={editing.target} season={season} target={editing.target} onDone={onClose} />
      ) : editing?.kind === 'forfeit' ? (
        <ForfeitForm season={season} onDone={onClose} />
      ) : null}
    </Sheet>
  );
}
