// The timeline pieces the private threads and the group chat share (Components 2, C-10, C-14): a
// day line; the person's own message (no name); a friend's (initial, name); a coach's, with
// "Written by AI · {time}" under it and on nothing else; and a fixed line with no bubble and no AI
// mark (an event line, the pint button's tap, a reply held back). A group message that quotes
// another shows the quote's line over its words. A coach bubble draws only the
// screened words it is handed; a failed or cut-off reply says so in the app's one fixed sentence.
// Colours by meaning (tokens/fourteen-roles.ts): your own bubble in the look's `mine`, a friend's
// initial on one of the six initials fills, and a coach's name in that coach's colour.
// A person's bubble may carry a picture above its words (US-209).

import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { initialOf } from '../lib/words';
import { useRoles, useTokens } from '../styles/theme';
import type { TextRole } from '../styles/tokens';
import { Text } from '../ui';
import { avatarRole } from '../ui/avatar-fill';
import type { Coach } from './coaches';
import type { ReplyState } from './reply';
import { THREAD_COPY } from './strings';

const LINE_LEVEL = 4;
const META_LEVEL = 6;
const DISC = 28;
const BUBBLE_MOST = '82%';

export function DayLine({ label }: { readonly label: string }) {
  const { spacing } = useTokens();
  return (
    <Text
      variant="eyebrow"
      tone="muted"
      style={[styles.centre, { paddingVertical: spacing.space2 }]}
      accessibilityRole="header"
    >
      {label}
    </Text>
  );
}

/** A line with no bubble and no AI mark: written by the app. */
export function FixedLine({ text, time }: { readonly text: string; readonly time?: string }) {
  const { spacing } = useTokens();
  return (
    <View style={[styles.centre, { gap: spacing.space1, paddingVertical: spacing.space1 }]}>
      <Text level={LINE_LEVEL} tone="muted" style={styles.centreText}>
        {text}
      </Text>
      {time === undefined ? null : (
        <Text level={META_LEVEL} tone="subtle">
          {time}
        </Text>
      )}
    </View>
  );
}

/** A quoted message's line over a bubble's words (the group chat's `replyTo`). */
function QuoteLine({
  quote,
  ink,
}: {
  readonly quote: string | undefined;
  readonly ink?: TextRole;
}) {
  if (quote === undefined) return null;
  return (
    <Text level={META_LEVEL} tone="muted" ink={ink} numberOfLines={2}>
      {quote}
    </Text>
  );
}

export type OwnBubbleProps = {
  readonly text: string;
  readonly time: string;
  /** Under the time: "Not sent" and the like. */
  readonly note?: string;
  /** The message it quotes, in words ("Hidden message" for one the reader may not see). */
  readonly quote?: string;
  /** A picture above the words (US-209); a message of a picture alone has no words. */
  readonly media?: ReactNode;
};

/** The words of a bubble; none for a picture sent without words. */
function Words({ text, ink }: { readonly text: string; readonly ink?: TextRole }) {
  if (text === '') return null;
  return (
    <Text level={LINE_LEVEL} ink={ink}>
      {text}
    </Text>
  );
}

export function OwnBubble({ text, time, note, quote, media }: OwnBubbleProps) {
  const { radii, spacing, thread } = useTokens();
  const { mine } = useRoles();
  const paint = {
    backgroundColor: mine,
    borderColor: thread.userBorder,
    borderRadius: radii.card,
    padding: spacing.space3,
  };
  return (
    <View style={[styles.own, { gap: spacing.space1 }]}>
      <View style={[styles.bubble, paint, { gap: spacing.space1 }]}>
        <QuoteLine quote={quote} ink="mineQuiet" />
        {media}
        <Words text={text} ink="mineForeground" />
      </View>
      <Text level={META_LEVEL} tone="subtle">
        {note === undefined ? time : `${time} · ${note}`}
      </Text>
    </View>
  );
}

export type FriendBubbleProps = {
  readonly name: string;
  readonly text: string;
  readonly time: string;
  readonly quote?: string;
  /** A picture above the words (US-209). */
  readonly media?: ReactNode;
};

export function FriendBubble({ name, text, time, quote, media }: FriendBubbleProps) {
  const { colours, radii, spacing } = useTokens();
  const roles = useRoles();
  const disc = { backgroundColor: roles[avatarRole(name)], borderRadius: radii.full };
  const paint = {
    backgroundColor: colours.card,
    borderColor: colours.border,
    borderRadius: radii.card,
    padding: spacing.space3,
  };
  return (
    <View style={[styles.row, { gap: spacing.space2 }]}>
      <View style={[styles.disc, disc]} accessibilityElementsHidden>
        <Text level={META_LEVEL} weight={600}>
          {initialOf(name)}
        </Text>
      </View>
      <View style={[styles.bubble, paint, { gap: spacing.space1 }]}>
        <Text level={META_LEVEL} weight={600}>
          {name}
        </Text>
        <QuoteLine quote={quote} />
        {media}
        <Words text={text} />
        <Text level={META_LEVEL} tone="subtle">
          {time}
        </Text>
      </View>
    </View>
  );
}

/** Each coach's colour, for its name (and its disc, where one is drawn). */
export const COACH_INK: Readonly<Record<Coach, TextRole>> = Object.freeze({
  auto: 'coachAuto',
  trainer: 'coachTrainer',
  chef: 'coachChef',
});

export type CoachBubbleProps = {
  readonly name: string;
  /** Which coach: its name takes that coach's colour. */
  readonly coach?: Coach | null;
  /** Screened words only (src/safety/screen.ts). */
  readonly text: string;
  /** The time it was written (now, while it streams): the AI caption always shows. */
  readonly time: string;
  readonly end: ReplyState;
};

function endNote(end: ReplyState, text: string): string | null {
  if (end === 'failed') return THREAD_COPY.couldNotReply;
  if (end === 'cut') return text === '' ? THREAD_COPY.couldNotReply : THREAD_COPY.cutOff;
  return null;
}

export function CoachBubble({ name, coach, text, time, end }: CoachBubbleProps) {
  const { radii, spacing, thread } = useTokens();
  const paint = {
    backgroundColor: thread.autoFill,
    borderColor: thread.autoBorder,
    borderRadius: radii.card,
    padding: spacing.space3,
  };
  const note = endNote(end, text);
  const writing = end === 'streaming' && text === '';
  return (
    <View style={[styles.coach, { gap: spacing.space1 }]}>
      <View style={[styles.bubble, paint, { gap: spacing.space1 }]}>
        <Text level={META_LEVEL} weight={600} ink={coach ? COACH_INK[coach] : undefined}>
          {name}
        </Text>
        {writing ? (
          <Text level={LINE_LEVEL} tone="muted">
            {THREAD_COPY.writing(name)}
          </Text>
        ) : null}
        {text === '' ? null : <Text level={LINE_LEVEL}>{text}</Text>}
        {note === null ? null : (
          <Text level={LINE_LEVEL} tone="muted">
            {note}
          </Text>
        )}
      </View>
      <Text level={META_LEVEL} tone="subtle">
        {THREAD_COPY.writtenByAi(time)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { alignSelf: 'center', alignItems: 'center' },
  centreText: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  own: { alignSelf: 'flex-end', alignItems: 'flex-end', maxWidth: BUBBLE_MOST },
  coach: { alignSelf: 'flex-start', maxWidth: BUBBLE_MOST },
  bubble: { borderWidth: StyleSheet.hairlineWidth, flexShrink: 1 },
  disc: { width: DISC, height: DISC, alignItems: 'center', justifyContent: 'center' },
});
