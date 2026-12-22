// Train together, under Start on a workout's page (PRD-009 US-903): the group's name on it (the one
// on screen; with two or more, a tap changes it), and the line that says what the others see. Offered
// while the server has it and the workout is one the server holds. The first time, the wording
// 2027-06 is asked for; with another workout under way it asks first, as Start does. The room opened
// is the room's page.

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { queryKeys } from '../api/query-keys';
import { isSharedRefusal, MoreFirstSheet, useMoreFirst } from '../consent/MoreFirst';
import { sharedOffered } from '../consent/health';
import { SHARED_WORDING } from '../consent/late-wordings';
import { useGroupClient, useMyGroups } from '../group/use-on-screen';
import { useOneAtATime } from '../lib/one-at-a-time';
import type { MyGroup } from '../group/on-screen';
import { useMe } from '../onboarding/use-me';
import { useTokens } from '../styles/theme';
import { Button, ListRow, Sheet, Text, useToast } from '../ui';
import { startAsk, type Player, type StartInput } from '../workouts/player';
import { START_COPY } from '../workouts/strings';
import { usePlayer } from '../workouts/use-player';
import { openRoom } from './api';
import { newLink } from './link';
import { roomPath } from './path';
import { roomRefusalCode, roomRefusalWords } from './room-view';
import type { WorkoutSource } from './schemas';
import { sourceOf } from './source';
import { JOIN_LINE, TOGETHER_START_COPY, TOGETHER_WORDING_COPY } from './strings';
import { writeLink } from './use-link';

type Input = () => Omit<StartInput, 'now'>;

/** Opens the room and goes to it; a refusal says why. */
function useOpen(groupId: string | null, input: Input, ask: (run: () => void) => void) {
  const { client, groupId: scoped } = useGroupClient(groupId ?? undefined);
  const queryClient = useQueryClient();
  const router = useRouter();
  const toast = useToast();
  const once = useOneAtATime();
  const open = useMutation({ mutationFn: (source: WorkoutSource) => openRoom(client, source) });
  const run = (source: WorkoutSource, replaces: number | null) =>
    once((settled) =>
      open.mutate(source, {
        onSuccess: (room) => {
          const { itemId, type, programme = null } = input();
          const mine = { itemId, type, programme };
          writeLink(newLink({ roomId: room.id, groupId: scoped, replaces, mine }, Date.now()));
          queryClient.setQueryData(queryKeys.together(scoped), { together: room });
          router.push(roomPath(scoped));
        },
        onError: (error) => {
          if (isSharedRefusal(error)) return ask(() => run(source, replaces));
          toast.show(roomRefusalWords(error));
          // the room they are in is on that page
          if (roomRefusalCode(error) === 'already_open') router.push(roomPath(scoped));
        },
        onSettled: settled,
      }),
    );
  return { run, busy: open.isPending };
}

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

type OfferProps = Readonly<{ source: WorkoutSource; input: Input }>;

function Offer({ source, input }: OfferProps) {
  const { spacing } = useTokens();
  const { groups, onScreen, several } = useMyGroups();
  const [picked, setPicked] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [asking, setAsking] = useState(false);
  const player = usePlayer();
  const more = useMoreFirst(SHARED_WORDING);
  const group = groups.find((each) => each.id === picked) ?? onScreen;
  const { run, busy } = useOpen(group?.id ?? null, input, more.ask);
  if (group === null) return null;
  const under = startAsk(player);
  const begin = () => (under === null ? run(source, null) : setAsking(true));
  return (
    <View style={{ gap: spacing.space2 }}>
      <Button
        label={TOGETHER_START_COPY.open(group.name)}
        accessibilityLabel={TOGETHER_START_COPY.openSaid(group.name)}
        variant="outline"
        busy={busy}
        onPress={() => more.first(begin)}
        fullWidth
      />
      {several ? (
        <Button
          label={TOGETHER_START_COPY.change}
          accessibilityLabel={TOGETHER_START_COPY.changeSaid(group.name)}
          variant="ghost"
          size="sm"
          onPress={() => setChoosing(true)}
        />
      ) : null}
      <Text level={5} tone="muted">
        {JOIN_LINE}
      </Text>
      <GroupSheet
        visible={choosing}
        groups={groups}
        chosen={group.id}
        onPick={setPicked}
        onClose={() => setChoosing(false)}
      />
      <ReplaceSheet
        visible={asking && under !== null}
        words={replaceWords(player)}
        onStart={() => {
          setAsking(false);
          run(source, player?.startedAt ?? null);
        }}
        onClose={() => setAsking(false)}
      />
      <MoreFirstSheet more={more} words={TOGETHER_WORDING_COPY} />
    </View>
  );
}

export function TrainTogether({ input }: { readonly input: Input }) {
  const consent = useMe().data?.consent;
  if (consent === undefined || !sharedOffered(consent)) return null;
  const source = sourceOf(input());
  return source === null ? null : <Offer source={source} input={input} />;
}
