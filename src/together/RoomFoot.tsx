// The keys at the foot of the room's page: Join, Start for everyone for the one who may, Start now or
// back to the workout. Keys and nothing else: what is said of them (what the others see) is on the page
// above (RoomScreen.tsx), which scrolls, so the bar never takes the screen at the largest text. The
// first Join asks for the wording 2027-06; with another workout under way it asks before putting it
// away, both in one sheet (AskSheet.tsx). Someone at their own end of this room is offered the newer
// one Today named.

import { useRouter } from 'expo-router';
import { useState } from 'react';

import { useMoreFirst } from '../consent/MoreFirst';
import { SHARED_WORDING } from '../consent/late-wordings';
import { routes } from '../navigation/routes';
import { Button } from '../ui';
import { useShownPlayer } from '../watch/shown-player';
import { PlayerFoot } from '../workouts/PlayerFoot';
import { BIG_BUTTON } from '../workouts/layout';
import { AskSheet } from './AskSheet';
import { keysOf, type Begin, type Phase } from './room-view';
import type { Room } from './schemas';
import { JOIN_LINE, ROOM_COPY } from './strings';
import { changeLink } from './use-link';
import { useRoomActions } from './use-room-actions';

type RoomFootProps = Readonly<{
  room: Room;
  groupId: string;
  phase: Phase;
  begin: Begin;
  /** A newer room to join, for someone at their own end of this one (room-view.ts newerOf). */
  newer: string | null;
  /** A join found that room closed to them. */
  onClosed: (roomId: string) => void;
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
      {keys.join || newer ? (
        <Button
          label={newer ? ROOM_COPY.joinNewer : ROOM_COPY.join}
          accessibilityHint={JOIN_LINE}
          busy={busy}
          onPress={onJoin}
          {...BIG}
        />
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

export function RoomFoot({ newer, onClosed, ...props }: RoomFootProps) {
  const { room, groupId, phase, begin, refetch, left } = props;
  const player = useShownPlayer();
  const more = useMoreFirst(SHARED_WORDING);
  const actions = useRoomActions({
    groupId,
    room,
    ask: more.ask,
    refetch,
    left,
    closed: onClosed,
  });
  const [asking, setAsking] = useState<'join' | 'begin' | null>(null);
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
      <AskSheet
        more={more}
        replacing={asking === null ? null : player}
        onReplace={replace}
        onClose={() => setAsking(null)}
      />
    </>
  );
}

/** Leave, while the person is in a room that goes on. */
export function LeaveRoom(props: Omit<RoomFootProps, 'phase' | 'begin' | 'newer' | 'onClosed'>) {
  const { room, groupId, refetch, left } = props;
  // leaving needs no wording, so there is nothing to ask
  const actions = useRoomActions({ groupId, room, ask: () => undefined, refetch, left });
  return (
    <Button label={ROOM_COPY.leave} variant="ghost" busy={actions.busy} onPress={actions.leave} />
  );
}
