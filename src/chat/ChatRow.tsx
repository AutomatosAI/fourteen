// One row of the group chat (Components 2, C-10, C-11): a day line, a friend's message, the
// person's own (sending, or "Not sent" with Try again), a coach's (its AI caption under it, and
// only there), a removed message or a reply held back (fixed lines), an event line, the round-up
// card, the safety card for the writer, and the room-busy line. A line about a friend carries its
// cheer (src/cheers/CheerLine.tsx). A friend's or a coach's message
// opens its actions on a long press (actions.ts: Report, and Block for a friend), and offers the
// same as accessibility actions, so nothing needs the gesture. A photo (US-209) is drawn by
// PhotoChatRow.tsx; the person's own photo offers Delete photo on the same long press.

import type { ReactNode } from 'react';
import { Pressable, View, type AccessibilityActionEvent } from 'react-native';

import { CheerLine, CheerUnder } from '../cheers/CheerLine';
import type { Coach } from '../coaches/coaches';
import { CoachBubble, DayLine, FixedLine, FriendBubble, OwnBubble } from '../coaches/Bubbles';
import { COACH_NAME, THREAD_COPY } from '../coaches/strings';
import { SafetyCard } from '../safety/SafetyCard';
import { DinnersLine } from '../group-dinners/DinnersLine';
import { useTokens } from '../styles/theme';
import { Button } from '../ui';
import {
  longPressSheet,
  messageActions,
  rowActionsOf,
  sheetFor,
  type ActionSheet,
} from './actions';
import { PhotoChatRow, PictureOf, photoRowLabel } from './PhotoChatRow';
import { LocalPreview } from '../photos/LocalPreview';
import { THUMB_MOST_HEIGHT, THUMB_WIDTH } from '../photos/PhotoThumb';
import { PHOTO_COPY } from '../photos/strings';
import { RoundUpCard } from './RoundUpCard';
import { CHAT_COPY } from './strings';
import type { ChatRow as Row, Quote } from './view';

export type ChatRowProps = {
  readonly row: Row;
  readonly onRetry: (localId: string) => void;
  /** A row's actions: the menu (long press) or one action's sheet (accessibility action). */
  readonly onActions: (sheet: ActionSheet) => void;
  /** A tap on a line's cheer (US-207): on, or taken back. */
  readonly onCheer?: (eventId: string, on: boolean) => void;
};

/** A message with actions: a long press opens them, and each is an accessibility action too. */
function WithActions(props: {
  readonly row: Row;
  readonly label: string;
  readonly onActions: ChatRowProps['onActions'];
  readonly children: ReactNode;
}) {
  const actions = messageActions(props.row);
  if (actions === null) return <>{props.children}</>;
  const onAction = (event: AccessibilityActionEvent) =>
    props.onActions(sheetFor(actions, event.nativeEvent.actionName));
  return (
    <Pressable
      onLongPress={() => props.onActions(longPressSheet(actions))}
      accessibilityLabel={props.label}
      accessibilityActions={rowActionsOf(actions)}
      onAccessibilityAction={onAction}
    >
      {props.children}
    </Pressable>
  );
}

const quoteWords = (quote: Quote | null) =>
  quote === null ? undefined : quote.kind === 'hidden' ? CHAT_COPY.hiddenQuote : quote.text;

function Pending({
  row,
  onRetry,
}: { readonly row: Extract<Row, { kind: 'pending' }> } & Pick<ChatRowProps, 'onRetry'>) {
  const { spacing } = useTokens();
  const media =
    row.previewUri === undefined ? undefined : (
      <LocalPreview
        uri={row.previewUri}
        label={PHOTO_COPY.yours}
        width={THUMB_WIDTH}
        maxHeight={THUMB_MOST_HEIGHT}
      />
    );
  if (!row.failed) return <OwnBubble text={row.text} time={CHAT_COPY.sending} media={media} />;
  return (
    <View style={{ gap: spacing.space1, alignItems: 'flex-end' }}>
      <OwnBubble text={row.text} time={CHAT_COPY.notSent} media={media} />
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

/** A fixed line: a week's dinners as the way to them, one about a friend with its cheer, or alone. */
function Line({ row, onCheer }: Pick<ChatRowProps, 'row' | 'onCheer'>) {
  const line = lineOf(row);
  if (line === null) return null;
  if (row.kind === 'event' && row.dinnersWeek !== undefined) {
    return <DinnersLine week={row.dinnersWeek} text={line.text} time={line.time} />;
  }
  if (row.kind === 'event' && row.cheer !== null && onCheer !== undefined) {
    return <CheerLine text={row.text} time={row.time} cheer={row.cheer} onCheer={onCheer} />;
  }
  return <FixedLine text={line.text} time={line.time} />;
}

type PhotoLineProps = Pick<ChatRowProps, 'onActions' | 'onCheer'> &
  Readonly<{ row: Extract<Row, { kind: 'photo' }> }>;

/** A photo, with its check-in's cheer under it: outside the pressable, so VoiceOver reaches it. */
function PhotoLine({ row, onActions, onCheer }: PhotoLineProps) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space1 }}>
      <WithActions row={row} label={photoRowLabel(row)} onActions={onActions}>
        <PhotoChatRow row={row} />
      </WithActions>
      {row.cheer === null || onCheer === undefined ? null : (
        <CheerUnder cheer={row.cheer} onCheer={onCheer} />
      )}
    </View>
  );
}

export function ChatRow({ row, onRetry, onActions, onCheer }: ChatRowProps) {
  if (lineOf(row) !== null) return <Line row={row} onCheer={onCheer} />;
  switch (row.kind) {
    case 'day':
      return <DayLine label={row.label} />;
    case 'roundUp':
      return <RoundUpCard roundUp={row.roundUp} />;
    case 'own':
      return (
        <WithActions
          row={row}
          label={CHAT_COPY.messageLabel(CHAT_COPY.you, row.text, row.time)}
          onActions={onActions}
        >
          <OwnBubble
            text={row.text}
            time={row.time}
            quote={quoteWords(row.quote)}
            media={<PictureOf picture={row} name={null} you />}
          />
        </WithActions>
      );
    case 'photo':
      return <PhotoLine row={row} onActions={onActions} onCheer={onCheer} />;
    case 'friend':
      return (
        <WithActions
          row={row}
          label={CHAT_COPY.messageLabel(nameOf(row.name), row.text, row.time)}
          onActions={onActions}
        >
          <FriendBubble
            name={nameOf(row.name)}
            text={row.text}
            time={row.time}
            quote={quoteWords(row.quote)}
            media={<PictureOf picture={row} name={row.name} you={false} />}
          />
        </WithActions>
      );
    case 'coach':
      return (
        <WithActions
          row={row}
          label={CHAT_COPY.messageLabel(coachName(row.coach), row.text, row.time)}
          onActions={onActions}
        >
          <CoachBubble
            name={coachName(row.coach)}
            coach={row.coach}
            text={row.text}
            time={row.time}
            end={row.end}
          />
        </WithActions>
      );
    case 'pending':
      return <Pending row={row} onRetry={onRetry} />;
    case 'safety':
      return <SafetyCard topic={row.topic} sent />;
    default:
      return null;
  }
}
