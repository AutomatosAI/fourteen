// One row of the group chat (Components 2, C-10, C-11): a day line, a friend's message, the
// person's own (sending, or "Not sent" with Try again), a coach's (its AI caption under it, and
// only there), a removed message or a reply held back (fixed lines), an event line, the round-up
// card, the safety card for the writer, and the room-busy line.

import { View } from 'react-native';

import type { Coach } from '../coaches/coaches';
import { CoachBubble, DayLine, FixedLine, FriendBubble, OwnBubble } from '../coaches/Bubbles';
import { COACH_NAME, THREAD_COPY } from '../coaches/strings';
import { SafetyCard } from '../safety/SafetyCard';
import { useTokens } from '../styles/theme';
import { Button } from '../ui';
import { RoundUpCard } from './RoundUpCard';
import { CHAT_COPY } from './strings';
import type { ChatRow as Row } from './view';

export type ChatRowProps = {
  readonly row: Row;
  readonly onRetry: (localId: string) => void;
};

function Pending({
  row,
  onRetry,
}: { readonly row: Extract<Row, { kind: 'pending' }> } & Pick<ChatRowProps, 'onRetry'>) {
  const { spacing } = useTokens();
  if (!row.failed) return <OwnBubble text={row.text} time={CHAT_COPY.sending} />;
  return (
    <View style={{ gap: spacing.space1, alignItems: 'flex-end' }}>
      <OwnBubble text={row.text} time={CHAT_COPY.notSent} />
      <Button
        label={CHAT_COPY.tryAgain}
        variant="outline"
        size="sm"
        onPress={() => onRetry(row.localId)}
      />
    </View>
  );
}

const nameOf = (name: string | null) => name ?? CHAT_COPY.someone;
const coachName = (coach: Coach | null) =>
  coach === null ? CHAT_COPY.someCoach : COACH_NAME[coach];

/** A row drawn as a fixed line: written by the app, no bubble, no AI mark. */
function lineOf(row: Row): Readonly<{ text: string; time?: string }> | null {
  switch (row.kind) {
    case 'event':
      return { text: row.text, time: row.time };
    case 'removed':
      return { text: CHAT_COPY.removed, time: row.time };
    case 'held':
      return { text: THREAD_COPY.heldBack, time: row.time };
    case 'stopped':
      return { text: CHAT_COPY.stopped };
    default:
      return null;
  }
}

export function ChatRow({ row, onRetry }: ChatRowProps) {
  const line = lineOf(row);
  if (line !== null) return <FixedLine text={line.text} time={line.time} />;
  switch (row.kind) {
    case 'day':
      return <DayLine label={row.label} />;
    case 'roundUp':
      return <RoundUpCard roundUp={row.roundUp} />;
    case 'own':
      return <OwnBubble text={row.text} time={row.time} />;
    case 'friend':
      return <FriendBubble name={nameOf(row.name)} text={row.text} time={row.time} />;
    case 'coach':
      return (
        <CoachBubble name={coachName(row.coach)} text={row.text} time={row.time} end={row.end} />
      );
    case 'pending':
      return <Pending row={row} onRetry={onRetry} />;
    case 'safety':
      return <SafetyCard topic={row.topic} sent />;
    default:
      return null;
  }
}
