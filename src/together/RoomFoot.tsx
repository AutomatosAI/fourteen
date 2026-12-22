// The keys at the foot of the room's page: Join (with the line that says what the others see), Start
// for everyone for the one who may, Start now or back to the workout. The first Join asks for the
// wording 2027-06; with another workout under way it asks before putting it away.

import { useRouter } from 'expo-router';
import { useState } from 'react';

import { MoreFirstSheet, useMoreFirst } from '../consent/MoreFirst';
import { SHARED_WORDING } from '../consent/late-wordings';
import { routes } from '../navigation/routes';
import { Button, Text } from '../ui';
import { PlayerFoot } from '../workouts/PlayerFoot';
import { BIG_BUTTON } from '../workouts/layout';
import { usePlayer } from '../workouts/use-player';
import { canStart, type Begin, type Phase } from './room-view';
import type { Room } from './schemas';
import { JOIN_LINE, ROOM_COPY, TOGETHER_WORDING_COPY } from './strings';
import { replaceWords, ReplaceSheet } from './TrainTogether';
import { changeLink } from './use-link';
import { useRoomActions } from './use-room-actions';

type RoomFootProps = Readonly<{
  room: Room;
  groupId: string;
  phase: Phase;
  begin: Begin;
  refetch: () => void;
  left: () => void;
}>;

type KeysProps = Readonly<{
  room: Room;
  phase: Phase;
  begin: Begin;
  busy: boolean;
  onJoin: () => void;
  onStart: () => void;
  onBegin: () => void;
}>;

const BIG = { fullWidth: true, minHeight: BIG_BUTTON } as const;

/** The bar and its keys; no bar when there is nothing to press. */
function Keys({ room, phase, begin, busy, onJoin, onStart, onBegin }: KeysProps) {
  const router = useRouter();
  const held = room.content === null;
  const joinable = phase === 'joinable' && !held;
  const starts = canStart(room) && !held;
  const running = begin.kind === 'running';
  if (![joinable, starts, running, begin.kind === 'ask'].includes(true)) return null;
  return (
    <PlayerFoot>
      {joinable ? (
        <>
          <Text level={4} tone="muted">
            {JOIN_LINE}
          </Text>
          <Button label={ROOM_COPY.join} busy={busy} onPress={onJoin} {...BIG} />
        </>
      ) : null}
      {starts ? <Button label={ROOM_COPY.startAll} busy={busy} onPress={onStart} {...BIG} /> : null}
      {begin.kind === 'ask' ? (
        <Button label={ROOM_COPY.beginNow} onPress={onBegin} {...BIG} />
      ) : null}
      {running ? (
        <Button
          label={ROOM_COPY.carryOn}
          onPress={() => router.push(routes.workoutPlayer)}
          {...BIG}
        />
      ) : null}
    </PlayerFoot>
  );
}

export function RoomFoot({ room, groupId, phase, begin, refetch, left }: RoomFootProps) {
  const player = usePlayer();
  const more = useMoreFirst(SHARED_WORDING);
  const actions = useRoomActions({ groupId, room, ask: more.ask, refetch, left });
  const [asking, setAsking] = useState<'join' | 'begin' | null>(null);
  const join = () => (player === null ? actions.join(null) : setAsking('join'));
  const replace = () => {
    setAsking(null);
    if (asking === 'join') actions.join(player?.startedAt ?? null);
    else changeLink(room.id, { replaces: player?.startedAt ?? null });
  };
  return (
    <>
      <Keys
        room={room}
        phase={phase}
        begin={begin}
        busy={actions.busy}
        onJoin={() => more.first(join)}
        onStart={actions.startAll}
        onBegin={() => setAsking('begin')}
      />
      <ReplaceSheet
        visible={asking !== null}
        words={replaceWords(player)}
        onStart={replace}
        onClose={() => setAsking(null)}
      />
      <MoreFirstSheet more={more} words={TOGETHER_WORDING_COPY} />
    </>
  );
}

/** Leave, while the person is in a room that goes on. */
export function LeaveRoom(props: Omit<RoomFootProps, 'phase' | 'begin'>) {
  const { room, groupId, refetch, left } = props;
  const more = useMoreFirst(SHARED_WORDING);
  const actions = useRoomActions({ groupId, room, ask: more.ask, refetch, left });
  return (
    <Button label={ROOM_COPY.leave} variant="ghost" busy={actions.busy} onPress={actions.leave} />
  );
}
