// Marking a big night (PRD-004 US-403), in a sheet: which night, what it is from a fixed list (no
// typed word goes anywhere), then who to tell. "Just me" stays on the phone; "Tell the group" names
// the group, as the pint sheet does, and says what it will see. Telling needs the wording that names
// big nights ("2027-05"): a person without it reads the lines here first, in this same sheet, then
// the telling carries on. Just me never asks. A refusal is said here and the sheet stays.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { HealthConsentStep } from '../consent/HealthConsentStep';
import { isMoreRefusal, useMoreFirst } from '../consent/MoreFirst';
import { MORE_VERSION } from '../consent/strings';
import { GroupChoice, useGroupChoice } from '../group/GroupChoice';
import { useMyGroups } from '../group/use-on-screen';
import { useOneAtATime } from '../lib/one-at-a-time';
import { useMe } from '../onboarding/use-me';
import { useTokens } from '../styles/theme';
import { Button, ListRow, Pill, Text, useAnnounce, useToast } from '../ui';
import { BIG_NIGHT_KINDS, type BigNightKind } from './kinds';
import { datesAhead } from './nights';
import { nightRefusalWords } from './refusals';
import { BIG_NIGHT_COPY, KIND_WORDS, NIGHT_WORDING_COPY } from './strings';
import { useFollowTold, useNightChanges } from './use-nights';
import { bigNightLine, nightPill } from './words';

export type BigNightFormProps = Readonly<{
  /** Today on the group's clock. */
  today: string;
  /** The night picked to start with. */
  start: string;
  onClose: () => void;
}>;

/** The two ways to mark it, one at a time, and what went wrong. */
function useMark({ today, onClose }: BigNightFormProps, groupId: string | undefined) {
  const toast = useToast();
  const once = useOneAtATime();
  const more = useMoreFirst();
  const changes = useNightChanges(today, groupId);
  const settled = useFollowTold(today);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const run = (change: () => Promise<void>, said: string) =>
    once((settled) => {
      setBusy(true);
      setFailed(null);
      change()
        .then(() => {
          toast.show(said);
          onClose();
        })
        .catch((error: unknown) => {
          if (isMoreRefusal(error)) more.ask(() => run(change, said));
          else setFailed(nightRefusalWords(error));
        })
        .finally(() => {
          setBusy(false);
          settled();
        });
    });
  return {
    more,
    busy,
    failed,
    justMe: (date: string, kind: BigNightKind) =>
      run(
        () => changes.justMe({ date, kind }),
        settled ? BIG_NIGHT_COPY.markedJustMe : BIG_NIGHT_COPY.onThisPhone,
      ),
    tell: (date: string, kind: BigNightKind) =>
      more.first(() => run(() => changes.tell({ date, kind }), BIG_NIGHT_COPY.markedTold)),
  };
}

function Choices<T extends string>({ title, options, value, onChange }: ChoicesProps<T>) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space2 }}>
      <Text variant="eyebrow">{title}</Text>
      <View style={[styles.wrap, { gap: spacing.space2 }]}>
        {options.map((option) => (
          <Pill
            key={option.value}
            label={option.label}
            selected={option.value === value}
            onPress={() => onChange(option.value)}
          />
        ))}
      </View>
    </View>
  );
}

type ChoicesProps<T extends string> = Readonly<{
  title: string;
  options: readonly Readonly<{ value: T; label: string }>[];
  value: T;
  onChange: (value: T) => void;
}>;

const KINDS = BIG_NIGHT_KINDS.map((value) => ({ value, label: KIND_WORDS[value] }));

export function BigNightForm(props: BigNightFormProps) {
  const { today, start, onClose } = props;
  const { spacing } = useTokens();
  const me = useMe().data;
  const { groups, several } = useMyGroups();
  const told = useGroupChoice();
  const toldName = groups.find((group) => group.id === told.groupId)?.name;
  const mark = useMark(props, told.groupId);
  const [date, setDate] = useState(start);
  const [kind, setKind] = useState<BigNightKind>('night_out');
  useAnnounce(mark.failed);
  const { waiting, close } = mark.more;
  if (waiting !== null) {
    const onAgreed = () => {
      close();
      waiting.run();
    };
    return (
      <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
        <HealthConsentStep
          agreed={me?.consent.version ?? null}
          version={MORE_VERSION}
          words={NIGHT_WORDING_COPY}
          onAgreed={onAgreed}
          onClose={close}
        />
      </View>
    );
  }
  return (
    <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {BIG_NIGHT_COPY.sheetTitle}
      </Text>
      <Choices
        title={BIG_NIGHT_COPY.when}
        options={datesAhead(today).map((value) => ({ value, label: nightPill(value, today) }))}
        value={date}
        onChange={setDate}
      />
      <Choices title={BIG_NIGHT_COPY.what} options={KINDS} value={kind} onChange={setKind} />
      <View style={{ gap: spacing.space3 }}>
        <Text variant="eyebrow">{BIG_NIGHT_COPY.who}</Text>
        <ListRow
          title={BIG_NIGHT_COPY.justMe}
          summary={BIG_NIGHT_COPY.justMeNote}
          onPress={() => mark.justMe(date, kind)}
          disabled={mark.busy}
        />
        <ListRow
          title={
            several && toldName !== undefined
              ? BIG_NIGHT_COPY.tellNamed(toldName)
              : BIG_NIGHT_COPY.tellGroup
          }
          summary={BIG_NIGHT_COPY.tellNote(
            bigNightLine(me?.displayName ?? '', { date, kind }, today),
          )}
          onPress={() => mark.tell(date, kind)}
          disabled={mark.busy}
        />
        <GroupChoice
          groupId={told.groupId}
          onChange={told.setGroupId}
          words={BIG_NIGHT_COPY.tellsWhich}
        />
      </View>
      {mark.failed === null ? null : (
        <Text level={4} tone="danger" accessibilityLiveRegion="polite">
          {mark.failed}
        </Text>
      )}
      <Button
        label={BIG_NIGHT_COPY.neverMind}
        variant="ghost"
        onPress={onClose}
        busy={mark.busy}
        fullWidth
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
});
