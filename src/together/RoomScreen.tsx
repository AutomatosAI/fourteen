// The room (PRD-009 US-903; routes.together): the workout, who is in and how far each is, the count
// down to the start, and who did it once it is over. The keys are RoomFoot.tsx; Report this sends the
// room (src/reports). Read and streamed only while it is on screen. A server without training
// together has no such page: it gives way to Today.

import { Redirect, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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
  OutOfDateNote,
  Screen,
  Text,
  useAnnounce,
} from '../ui';
import { useOnWatch, useShownPlayer } from '../watch/shown-player';
import { CountFace } from '../workouts/Dial';
import { FINISH_FACE } from '../workouts/dial-model';
import { onPhoneClock, secondsToStart } from './clock';
import { newLink } from './link';
import { People } from './People';
import { progressOf, roomsPlayer } from './progress';
import { RoomFinish } from './RoomFinish';
import { LeaveRoom, RoomFoot } from './RoomFoot';
import { adopts, canLeave, keysOf, marksOf, newerOf, phaseOf, type Phase } from './room-view';
import { statusWords, writerWords } from './room-words';
import type { Room } from './schemas';
import { JOIN_LINE, ROOM_COPY } from './strings';
import { useBegin } from './use-begin';
import { readLink, useRoomLink, writeLink } from './use-link';
import { useOnView, useWhileOnTop } from './use-on-view';
import { useRoom } from './use-room';
import { useRoomProgress } from './use-room-progress';

const ABOVE_THE_FOOT = ['top', 'left', 'right'] as const;

/** A room the server has the person in is kept on the phone, also when another launch joined it. */
function useAdopt(room: Room | null, groupId: string) {
  useEffect(() => {
    if (room === null || !adopts(room, readLink())) return;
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
  asked: string | null;
  offset: number;
  stale: boolean;
  on: boolean;
  refetch: () => void;
}>;

/** The workout's name, and who wrote it: a coach's words carry the AI caption. */
function Title({ room }: Readonly<{ room: Room }>) {
  const { spacing } = useTokens();
  const writer = writerWords(room);
  return (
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
  );
}

/** The room's workout in full, and Report this for it. */
function TheWorkout({ room }: Readonly<{ room: Room }>) {
  const [reporting, setReporting] = useState(false);
  return (
    <>
      {room.content === null ? null : <ContentView content={room.content} />}
      <Button label={ROOM_COPY.report} variant="ghost" onPress={() => setReporting(true)} />
      <ReportSheet
        visible={reporting}
        target={{ kind: 'together', roomId: room.id }}
        onClose={() => setReporting(false)}
      />
    </>
  );
}

/** Who is in, the person's own mark from their player while this room's is under way. */
function useMarks(room: Room, running: boolean, stale: boolean) {
  const player = roomsPlayer(useRoomLink(), useShownPlayer(), useOnWatch());
  const own = running && player !== null ? progressOf(player) : null;
  const marks = marksOf(room, own, stale);
  useAnnounce(ROOM_COPY.cameIn(listInWords(marks.map((mark) => mark.name))), true, {
    changesOnly: true,
  });
  return marks;
}

/** Before joining, what the others will see (PRD-009: joining is agreeing to it). */
function BeforeJoining({ newer }: Readonly<{ newer: boolean }>) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space1 }}>
      {newer ? <Text level={4}>{ROOM_COPY.newer}</Text> : null}
      <Text level={4} tone="muted">
        {JOIN_LINE}
      </Text>
    </View>
  );
}

function Shown({ room, groupId, asked, offset, stale, on, refetch }: ShownProps) {
  const { spacing } = useTokens();
  // with no bar at the foot, the last of the page clears the phone's own bottom edge
  const { bottom } = useSafeAreaInsets();
  const goBack = useWhileOnTop(useGoBack(routes.home));
  const begin = useBegin(room, offset, on);
  const phase = phaseOf(room, offset, Date.now());
  const marks = useMarks(room, begin.kind === 'running', stale);
  const [closed, setClosed] = useState<string | null>(null);
  const newer = newerOf(room, phase, asked, closed);
  const joins = newer !== null || keysOf(room, phase, begin.kind).join;
  const foot = { room, groupId, refetch, left: goBack };
  return (
    <>
      <ScrollView
        style={styles.grow}
        contentContainerStyle={{
          padding: spacing.space4,
          paddingBottom: spacing.space4 + bottom,
          gap: spacing.space4,
        }}
      >
        <Title room={room} />
        <Status
          room={room}
          phase={phase}
          offset={offset}
          words={statusWords(room, phase, begin.kind)}
        />
        {joins ? <BeforeJoining newer={newer !== null} /> : null}
        {stale ? (
          <OutOfDateNote
            words={begin.kind === 'running' ? ROOM_COPY.noSignal : ROOM_COPY.lastRead}
          />
        ) : null}
        {/* the line above has already said the room may be out of date */}
        {phase === 'over' || phase === 'ended_mine' ? (
          <RoomFinish room={room} stale={false} />
        ) : null}
        {/* once it is over, who did it says it all */}
        {phase === 'over' ? null : <People marks={marks} stale={stale} />}
        {canLeave(room) ? <LeaveRoom {...foot} /> : null}
        <TheWorkout room={room} />
      </ScrollView>
      <RoomFoot {...foot} phase={phase} begin={begin} newer={newer} onClosed={setClosed} />
    </>
  );
}

function InGroup({ groupId, asked }: Readonly<{ groupId: string; asked: string | null }>) {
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
  const shown = { room, groupId, asked, offset, stale, on, refetch };
  return <Shown key={room.id} {...shown} />;
}

type RoomScreenProps = Readonly<{
  /** The group the link named, or null for the one on screen. */
  group: string | null;
  /** The room Today named; the page shows the one the server answers. */
  asked: string | null;
}>;

export function RoomScreen({ group, asked }: RoomScreenProps) {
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
        <InGroup key={groupId} groupId={groupId} asked={asked} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
});
