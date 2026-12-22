// The room (PRD-009 US-903; routes.together): the workout, who is in and how far each is, the count
// down to the start, and who did it once it is over. The keys are RoomFoot.tsx; Report this sends the
// room (src/reports). Read and streamed only while it is on screen. A server without training
// together has no such page: it gives way to Today.

import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ContentView } from '../book/ContentView';
import { sharedOffered } from '../consent/health';
import { useMyGroups } from '../group/use-on-screen';
import { listInWords } from '../lib/words';
import { routes } from '../navigation/routes';
import { useGoBack } from '../navigation/use-go-back';
import { useMe } from '../onboarding/use-me';
import { ReportSheet } from '../reports/ReportSheet';
import { useTokens } from '../styles/theme';
import {
  Button,
  EmptyState,
  ErrorState,
  Header,
  LoadingState,
  Screen,
  Text,
  useAnnounce,
} from '../ui';
import { CountFace } from '../workouts/Dial';
import { FINISH_FACE } from '../workouts/dial-model';
import { onPhoneClock, secondsToStart } from './clock';
import { newLink } from './link';
import { People } from './People';
import { RoomFinish } from './RoomFinish';
import { LeaveRoom, RoomFoot } from './RoomFoot';
import { canLeave, marksOf, mineIn, phaseOf, type Phase } from './room-view';
import { statusWords, writerWords } from './room-words';
import type { Room } from './schemas';
import { ROOM_COPY } from './strings';
import { useBegin } from './use-begin';
import { readLink, writeLink } from './use-link';
import { useOnView } from './use-on-view';
import { useRoom } from './use-room';
import { useRoomProgress } from './use-room-progress';

const ABOVE_THE_FOOT = ['top', 'left', 'right'] as const;

/** A room the server has the person in is kept on the phone, also when another launch joined it. */
function useAdopt(room: Room | null, groupId: string) {
  useEffect(() => {
    if (room === null || room.state === 'over' || mineIn(room) === null) return;
    if (readLink()?.roomId === room.id) return;
    writeLink(newLink({ roomId: room.id, groupId, replaces: null, mine: null }, Date.now()));
  }, [room, groupId]);
}

function Status({ room, phase, offset, words }: StatusProps) {
  const counting = phase === 'countdown' && room.startsAt !== null;
  const seconds = counting
    ? secondsToStart(onPhoneClock(room.startsAt ?? '', offset), Date.now())
    : 0;
  useAnnounce(words, true, { changesOnly: true });
  return counting && seconds > 0 ? (
    <CountFace
      size={FINISH_FACE}
      value={seconds}
      label={ROOM_COPY.startsIn(seconds)}
      unit={ROOM_COPY.secondsWord(seconds)}
    />
  ) : (
    <Text level={2} weight={600}>
      {words}
    </Text>
  );
}

type StatusProps = Readonly<{ room: Room; phase: Phase; offset: number; words: string }>;

type ShownProps = Readonly<{
  room: Room;
  groupId: string;
  offset: number;
  stale: boolean;
  on: boolean;
  refetch: () => void;
}>;

function Shown({ room, groupId, offset, stale, on, refetch }: ShownProps) {
  const { spacing } = useTokens();
  const goBack = useGoBack(routes.home);
  const begin = useBegin(room, offset, on);
  const [reporting, setReporting] = useState(false);
  const phase = phaseOf(room, offset, Date.now());
  const marks = marksOf(room, null, stale);
  const writer = writerWords(room);
  const names = listInWords(marks.map((mark) => mark.name));
  useAnnounce(ROOM_COPY.cameIn(names), true, { changesOnly: true });
  const foot = { room, groupId, refetch, left: goBack };
  return (
    <>
      <ScrollView
        style={styles.grow}
        contentContainerStyle={{ padding: spacing.space4, gap: spacing.space4 }}
      >
        <View style={{ gap: spacing.space1 }}>
          <Text variant="title" level={2} accessibilityRole="header">
            {room.content?.title ?? ROOM_COPY.held}
          </Text>
          {writer === null ? null : (
            <Text level={5} tone="subtle">
              {writer}
            </Text>
          )}
        </View>
        <Status
          room={room}
          phase={phase}
          offset={offset}
          words={statusWords(room, phase, begin.kind)}
        />
        {stale ? (
          <Text level={4} tone="muted" accessibilityLiveRegion="polite">
            {ROOM_COPY.noSignal}
          </Text>
        ) : null}
        {phase === 'over' || phase === 'ended_mine' ? (
          <RoomFinish room={room} stale={stale} />
        ) : null}
        <People marks={marks} stale={stale} />
        {room.content === null ? null : <ContentView content={room.content} />}
        {canLeave(room) ? <LeaveRoom {...foot} /> : null}
        <Button label={ROOM_COPY.report} variant="ghost" onPress={() => setReporting(true)} />
      </ScrollView>
      <RoomFoot {...foot} phase={phase} begin={begin} />
      <ReportSheet
        visible={reporting}
        target={{ kind: 'together', roomId: room.id }}
        onClose={() => setReporting(false)}
      />
    </>
  );
}

function InGroup({ groupId }: { readonly groupId: string }) {
  const on = useOnView();
  const goBack = useGoBack(routes.home);
  const { room, offset, stale, error, refetch } = useRoom(groupId, on);
  useRoomProgress();
  useAdopt(room ?? null, groupId);
  if (room === undefined) {
    return error === null ? (
      <LoadingState label={ROOM_COPY.loading} />
    ) : (
      <ErrorState error={error} onRetry={refetch} />
    );
  }
  if (room === null || offset === null) {
    return (
      <EmptyState title={ROOM_COPY.none} action={{ label: ROOM_COPY.back, onPress: goBack }} />
    );
  }
  const shown = { room, groupId, offset, stale, on, refetch };
  return <Shown key={room.id} {...shown} />;
}

/** `group`: the group the link named, or null for the one on screen. */
export function RoomScreen({ group }: { readonly group: string | null }) {
  const consent = useMe().data?.consent;
  const onScreen = useMyGroups().onScreen?.id ?? null;
  const router = useRouter();
  const groupId = group ?? onScreen;
  if (consent !== undefined && !sharedOffered(consent)) return <Redirect href={routes.home} />;
  return (
    <Screen edges={ABOVE_THE_FOOT}>
      <Header title={ROOM_COPY.title} backFallback={routes.home} />
      {groupId === null ? (
        <EmptyState
          title={ROOM_COPY.none}
          action={{ label: ROOM_COPY.back, onPress: () => router.replace(routes.home) }}
        />
      ) : (
        <InGroup key={groupId} groupId={groupId} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
});
