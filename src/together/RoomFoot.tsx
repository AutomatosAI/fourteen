// The keys at the foot of the room's page: Join (with the line that says what the others see), Start
// for everyone for the one who may, Start now or back to the workout. The first Join asks for the
// wording 2027-06; with another workout under way it asks before putting it away. Someone at their own
// end of this room is offered the newer one Today named.

import { useRouter } from 'expo-router';
import { useState } from 'react';

import { MoreFirstSheet, useMoreFirst } from '../consent/MoreFirst';
import { SHARED_WORDING } from '../consent/late-wordings';
import { routes } from '../navigation/routes';
import { Button, Text } from '../ui';
import { PlayerFoot } from '../workouts/PlayerFoot';
import { BIG_BUTTON } from '../workouts/layout';
import { usePlayer } from '../workouts/use-player';
import { keysOf, newerOf, type Begin, type Phase } from './room-view';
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
  /** The room Today named, when that is how the page was opened. */
  asked: string | null;
  refetch: () => void;
  left: () => void;
}>;

type KeysProps = Readonly<{
  room: Room;
  phase: Phase;
  begin: Begin;
  newer: boolean;
  busy: boolean;
  onJoin: () => void;
  onStart: () => void;
  onBegin: () => void;
}>;

const BIG = { fullWidth: true, minHeight: BIG_BUTTON } as const;

/** The bar and its keys; no bar when there is nothing to press. */
function Keys({ room, phase, begin, newer, busy, onJoin, onStart, onBegin }: KeysProps) {
  const router = useRouter();
  const keys = keysOf(room, phase, begin.kind);
  if (!newer && !Object.values(keys).includes(true)) return null;
  return (
    <PlayerFoot>
      {newer ? <Text level={4}>{ROOM_COPY.newer}</Text> : null}
      {keys.join || newer ? (
        <>
          <Text level={4} tone="muted">
            {JOIN_LINE}
          </Text>
          <Button
            label={newer ? ROOM_COPY.joinNewer : ROOM_COPY.join}
            busy={busy}
            onPress={onJoin}
            {...BIG}
          />
        </>
      ) : null}
      {keys.start ? (
        <Button label={ROOM_COPY.startAll} busy={busy} onPress={onStart} {...BIG} />
      ) : null}
      {keys.now ? <Button label={ROOM_COPY.beginNow} onPress={onBegin} {...BIG} /> : null}
      {keys.back ? (
        <Button
          label={ROOM_COPY.carryOn}
          onPress={() => router.dismissTo(routes.workoutPlayer)}
          {...BIG}
        />
      ) : null}
    </PlayerFoot>
  );
}

export function RoomFoot({ asked, ...props }: RoomFootProps) {
  const { room, groupId, phase, begin, refetch, left } = props;
  const player = usePlayer();
  const more = useMoreFirst(SHARED_WORDING);
  const actions = useRoomActions({ groupId, room, ask: more.ask, refetch, left });
  const [asking, setAsking] = useState<'join' | 'begin' | null>(null);
  const newer = newerOf(room, phase, asked);
  const joining = newer ?? room.id;
  const join = () => (player === null ? actions.join(null, joining) : setAsking('join'));
  const replace = () => {
    setAsking(null);
    if (asking === 'join') actions.join(player?.startedAt ?? null, joining);
    else changeLink(room.id, { replaces: player?.startedAt ?? null });
  };
  return (
    <>
      <Keys
        room={room}
        phase={phase}
        begin={begin}
        newer={newer !== null}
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
export function LeaveRoom(props: Omit<RoomFootProps, 'phase' | 'begin' | 'asked'>) {
  const { room, groupId, refetch, left } = props;
  // leaving needs no wording, so there is nothing to ask
  const actions = useRoomActions({ groupId, room, ask: () => undefined, refetch, left });
  return (
    <Button label={ROOM_COPY.leave} variant="ghost" busy={actions.busy} onPress={actions.leave} />
  );
}
