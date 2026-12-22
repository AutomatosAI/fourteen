// Train together, under Start on a workout's page (PRD-009 US-903): the group's name on it (the one
// on screen; with two or more, a tap changes it), and the line that says what the others see. Offered
// while the server has it and the workout is one the server holds. The first time, the wording
// 2027-06 is asked for; with another workout under way it asks first, as Start does. The room opened
// is the room's page.

import { useState } from 'react';
import { View } from 'react-native';

import { MoreFirstSheet, useMoreFirst } from '../consent/MoreFirst';
import { sharedOffered } from '../consent/health';
import { SHARED_WORDING } from '../consent/late-wordings';
import { useMyGroups } from '../group/use-on-screen';
import type { MyGroup } from '../group/on-screen';
import { useMe } from '../onboarding/use-me';
import { useTokens } from '../styles/theme';
import { Button, ListRow, Sheet, Text } from '../ui';
import { startAsk, type Player } from '../workouts/player';
import { START_COPY } from '../workouts/strings';
import { usePlayer } from '../workouts/use-player';
import type { WorkoutSource } from './schemas';
import { sourceOf } from './source';
import { JOIN_LINE, TOGETHER_START_COPY, TOGETHER_WORDING_COPY } from './strings';
import { useOpenRoom, type StartingInput } from './use-open-room';

type GroupSheetProps = Readonly<{
  visible: boolean;
  groups: readonly MyGroup[];
  chosen: string | null;
  onPick: (groupId: string) => void;
  onClose: () => void;
}>;

function GroupSheet({ visible, groups, chosen, onPick, onClose }: GroupSheetProps) {
  const { spacing } = useTokens();
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
        <Text variant="title" level={3} accessibilityRole="header">
          {TOGETHER_START_COPY.groupsTitle}
        </Text>
        {groups.map((group) => (
          <ListRow
            key={group.id}
            title={group.name}
            selected={group.id === chosen}
            onPress={() => {
              onPick(group.id);
              onClose();
            }}
          />
        ))}
      </View>
    </Sheet>
  );
}

type ReplaceProps = Readonly<{
  visible: boolean;
  words: string;
  onStart: () => void;
  onClose: () => void;
}>;

export function ReplaceSheet({ visible, words, onStart, onClose }: ReplaceProps) {
  const { spacing } = useTokens();
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
        <Text variant="title" level={3} accessibilityRole="header">
          {START_COPY.title}
        </Text>
        <Text level={4}>{words}</Text>
        <Button label={START_COPY.start} onPress={onStart} fullWidth />
        <Button label={START_COPY.carryOn} variant="ghost" onPress={onClose} fullWidth />
      </View>
    </Sheet>
  );
}

/** What Start would ask of the workout under way. */
export function replaceWords(player: Player | null): string {
  const under = startAsk(player);
  if (under === null) return '';
  return under.finished ? START_COPY.finished(under.title) : START_COPY.running(under.title);
}

type OfferProps = Readonly<{ source: WorkoutSource; input: StartingInput }>;

type KeysProps = Readonly<{
  group: MyGroup;
  several: boolean;
  workout: string;
  busy: boolean;
  onOpen: () => void;
  onChange: () => void;
}>;

/** The key with the group's name on it, the way to another group, and what the others see. */
function OfferKeys({ group, several, workout, busy, onOpen, onChange }: KeysProps) {
  return (
    <>
      <Button
        label={TOGETHER_START_COPY.open(group.name)}
        accessibilityLabel={TOGETHER_START_COPY.openSaid(group.name, workout)}
        variant="outline"
        busy={busy}
        onPress={onOpen}
        fullWidth
      />
      {several ? (
        <Button
          label={TOGETHER_START_COPY.change}
          accessibilityLabel={TOGETHER_START_COPY.changeSaid(group.name)}
          variant="ghost"
          size="sm"
          onPress={onChange}
        />
      ) : null}
      <Text level={5} tone="muted">
        {JOIN_LINE}
      </Text>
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

function Offer({ source, input }: OfferProps) {
  const { spacing } = useTokens();
  const { groups, group, several, pick } = useChosenGroup();
  const [sheet, setSheet] = useState<'groups' | 'replace' | null>(null);
  const player = usePlayer();
  const more = useMoreFirst(SHARED_WORDING);
  const { run, busy } = useOpenRoom(group?.id ?? null, input, more.ask);
  if (group === null) return null;
  const begin = () => (startAsk(player) === null ? run(source, null) : setSheet('replace'));
  const close = () => setSheet(null);
  return (
    <View style={{ gap: spacing.space2 }}>
      <OfferKeys
        group={group}
        several={several}
        workout={input().workout.title}
        busy={busy}
        onOpen={() => more.first(begin)}
        onChange={() => setSheet('groups')}
      />
      <GroupSheet
        visible={sheet === 'groups'}
        groups={groups}
        chosen={group.id}
        onPick={pick}
        onClose={close}
      />
      <ReplaceSheet
        visible={sheet === 'replace' && player !== null}
        words={replaceWords(player)}
        onStart={() => {
          close();
          run(source, player?.startedAt ?? null);
        }}
        onClose={close}
      />
      <MoreFirstSheet more={more} words={TOGETHER_WORDING_COPY} />
    </View>
  );
}

export function TrainTogether({ input }: { readonly input: StartingInput }) {
  const consent = useMe().data?.consent;
  if (consent === undefined || !sharedOffered(consent)) return null;
  const source = sourceOf(input());
  return source === null ? null : <Offer source={source} input={input} />;
}
