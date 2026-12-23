// The owner's changes in Group settings (C-GS, PATCH /v1/groups/current): a target's number, or
// back to the one the server proposes; and the forfeit line, which may be left blank for none.
// Each is a sheet with its field, its words for a refusal, and Save. The current season's by
// default; the next season's (PRD-002 US-201) when opened from its rows, sent with its id and
// headed "From 1 January" so the owner knows which season they are changing.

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
import type { SeasonTerms } from '../schemas';
import { GROUP_EDIT_COPY, START_COPY } from '../strings';
import { useChangeGroup } from '../use-group';

const TITLE_LEVEL = 4;
const NOTE_LEVEL = 3;
const NUMBER_DIGITS = 4;

export type TargetName = 'sessions' | 'dryDays';
/** What the sheet changes; `next` for the season to come rather than the current one. */
export type Editing =
  | Readonly<{ kind: 'target'; target: TargetName; next?: boolean }>
  | Readonly<{ kind: 'forfeit'; next?: boolean }>;

/** Which season a change goes to: its id (none for the current one) and the heading naming it. */
export type SeasonTarget = Readonly<{ seasonId?: string; heading?: string }>;

function Heading({ words }: { readonly words?: string }) {
  if (!words) return null;
  return (
    <Text level={NOTE_LEVEL} tone="muted">
      {words}
    </Text>
  );
}

function Note({ words }: { readonly words?: string }) {
  useAnnounce(words);
  if (!words) return null;
  return (
    <Text level={NOTE_LEVEL} tone="accent" accessibilityRole="alert">
      {words}
    </Text>
  );
}

type FormProps = {
  readonly season: SeasonTerms;
  readonly target: SeasonTarget;
  readonly onDone: () => void;
};

/** The season named in a change: nothing for the current one. */
const named = (target: SeasonTarget) =>
  target.seasonId === undefined ? {} : { seasonId: target.seasonId };

function TargetForm({
  season,
  target: to,
  name: target,
  onDone,
}: FormProps & { readonly name: TargetName }) {
  const { spacing } = useTokens();
  const change = useChangeGroup();
  const [typed, setTyped] = useState(String(season.targets[target].value));
  const [problem, setProblem] = useState<string | undefined>();
  const send = (value: number | null) =>
    change.mutate({ ...named(to), targets: { [target]: value } }, { onSuccess: onDone });
  const save = () => {
    const value = targetToSend(typed);
    setProblem(value === null ? GROUP_EDIT_COPY.numberInvalid : undefined);
    if (value !== null) send(value);
  };
  const title =
    target === 'sessions' ? GROUP_EDIT_COPY.sessionsTitle : GROUP_EDIT_COPY.dryDaysTitle;
  return (
    <View style={{ gap: spacing.space4 }}>
      <Heading words={to.heading} />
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
        onSubmitEditing={save}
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

function ForfeitForm({ season, target, onDone }: FormProps) {
  const { spacing } = useTokens();
  const change = useChangeGroup();
  const [typed, setTyped] = useState(season.forfeit ?? '');
  const problem = forfeitProblem(typed);
  const save = () => {
    if (problem === null) {
      change.mutate({ ...named(target), forfeit: forfeitToSend(typed) }, { onSuccess: onDone });
    }
  };
  return (
    <View style={{ gap: spacing.space4 }}>
      <Heading words={target.heading} />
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
        onSubmitEditing={save}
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
  /** The terms of the season being changed: the current one's, or the next one's. */
  readonly season: SeasonTerms;
  /** The next season's id and heading when `editing.next`; nothing for the current season. */
  readonly target?: SeasonTarget;
  readonly onClose: () => void;
};

/** One sheet for the owner's changes; each opening starts from what the server holds. */
export function EditSheet({ editing, season, target = {}, onClose }: EditSheetProps) {
  return (
    <Sheet visible={editing !== null} onClose={onClose}>
      {editing?.kind === 'target' ? (
        <TargetForm
          key={`${editing.target}-${target.seasonId ?? 'current'}`}
          season={season}
          target={target}
          name={editing.target}
          onDone={onClose}
        />
      ) : editing?.kind === 'forfeit' ? (
        <ForfeitForm
          key={target.seasonId ?? 'current'}
          season={season}
          target={target}
          onDone={onClose}
        />
      ) : null}
    </Sheet>
  );
}
