// Train together, under Start on a workout's page (PRD-009 US-903): the group's name on it (the one
// on screen; with two or more, a tap changes it), and the line that says what the others see. Offered
// while the server has it and the workout is one the server holds. The first time, the wording
// 2027-06 is asked for; with another workout under way it asks first, as Start does. The room opened
// is the room's page. All of what it asks is one sheet (AskSheet.tsx).

import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { useMoreFirst } from '../consent/MoreFirst';
import { sharedOffered } from '../consent/health';
import { SHARED_WORDING } from '../consent/late-wordings';
import { useMyGroups } from '../group/use-on-screen';
import type { MyGroup } from '../group/on-screen';
import { useMe } from '../onboarding/use-me';
import { useTokens } from '../styles/theme';
import { Button, ListRow, Text } from '../ui';
import { useShownPlayer } from '../watch/shown-player';
import { startAsk } from '../workouts/player';
import { AskSheet } from './AskSheet';
import { nameFits } from './offer';
import type { WorkoutSource } from './schemas';
import { sourceOf } from './source';
import { JOIN_LINE, TOGETHER_START_COPY } from './strings';
import { useOpenRoom, type StartingInput } from './use-open-room';

type GroupsProps = Readonly<{
  groups: readonly MyGroup[];
  chosen: string;
  onPick: (groupId: string) => void;
}>;

function Groups({ groups, chosen, onPick }: GroupsProps) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {TOGETHER_START_COPY.groupsTitle}
      </Text>
      {groups.map((group) => (
        <ListRow
          key={group.id}
          title={group.name}
          selected={group.id === chosen}
          onPress={() => onPick(group.id)}
        />
      ))}
    </View>
  );
}

type KeysProps = Readonly<{
  group: MyGroup;
  several: boolean;
  workout: string;
  busy: boolean;
  line: boolean;
  onOpen: () => void;
  onChange: () => void;
}>;

/** The key with the group's name on it (under it where the key has no room for it: a long name, large
 * text), the way to another group, and what the others see. */
function OfferKeys({ group, several, workout, busy, line, onOpen, onChange }: KeysProps) {
  const onKey = nameFits(group.name, useWindowDimensions().fontScale);
  return (
    <>
      <Button
        label={onKey ? TOGETHER_START_COPY.open(group.name) : TOGETHER_START_COPY.openShort}
        accessibilityLabel={TOGETHER_START_COPY.openSaid(group.name, workout)}
        variant="outline"
        busy={busy}
        onPress={onOpen}
        fullWidth
      />
      {onKey ? null : <Text level={5}>{TOGETHER_START_COPY.withGroup(group.name)}</Text>}
      {several ? (
        <Button
          label={TOGETHER_START_COPY.change}
          accessibilityLabel={TOGETHER_START_COPY.changeSaid(group.name)}
          variant="ghost"
          size="sm"
          onPress={onChange}
        />
      ) : null}
      {line ? (
        <Text level={5} tone="muted">
          {JOIN_LINE}
        </Text>
      ) : null}
    </>
  );
}

/** The group a room would be opened in: the one on screen, or the one tapped instead. */
function useChosenGroup() {
  const { groups, onScreen, several } = useMyGroups();
  const [picked, setPicked] = useState<string | null>(null);
  const group = groups.find((each) => each.id === picked) ?? onScreen;
  return { groups, group, several, pick: setPicked };
}

type OfferProps = Readonly<{ source: WorkoutSource; input: StartingInput; line: boolean }>;

function Offer({ source, input, line }: OfferProps) {
  const { spacing } = useTokens();
  const { groups, group, several, pick } = useChosenGroup();
  const [asking, setAsking] = useState<'groups' | 'replace' | null>(null);
  const player = useShownPlayer();
  const more = useMoreFirst(SHARED_WORDING);
  const { run, busy } = useOpenRoom(group?.id ?? null, input, more.ask);
  if (group === null) return null;
  const begin = () => (startAsk(player) === null ? run(source, null) : setAsking('replace'));
  const close = () => setAsking(null);
  const picked = (groupId: string) => {
    pick(groupId);
    close();
  };
  return (
    <View style={{ gap: spacing.space2 }}>
      <OfferKeys
        group={group}
        several={several}
        workout={input().workout.title}
        busy={busy}
        line={line}
        onOpen={() => more.first(begin)}
        onChange={() => setAsking('groups')}
      />
      <AskSheet
        more={more}
        replacing={asking === 'replace' ? player : null}
        onReplace={() => {
          close();
          run(source, player?.startedAt ?? null);
        }}
        onClose={close}
      >
        {asking === 'groups' ? <Groups groups={groups} chosen={group.id} onPick={picked} /> : null}
      </AskSheet>
    </View>
  );
}

type TrainTogetherProps = Readonly<{
  input: StartingInput;
  /** Whether it says what the others see: not again under each of several on one page. */
  line?: boolean;
}>;

export function TrainTogether({ input, line = true }: TrainTogetherProps) {
  const consent = useMe().data?.consent;
  if (consent === undefined || !sharedOffered(consent)) return null;
  const source = sourceOf(input());
  return source === null ? null : <Offer source={source} input={input} line={line} />;
}
