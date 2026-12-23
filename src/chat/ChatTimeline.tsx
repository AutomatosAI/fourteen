// The group chat's timeline (C-10, C-11; use-chat.ts, view.ts): "Show earlier" at its top while
// there is more, the out-of-date line after a failed refresh, the line for messages that could not
// be read, then the rows. It follows the newest message, or, after a tap on a push that named an
// item the timeline holds, scrolls to that item once (focusRow). A friend's or a coach's message
// hands its actions up (actions.ts). A line about a friend takes a cheer (src/cheers). Last, while
// a coach writes in the group, "Chef is answering…" (AnsweringLine.tsx, US-307).

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { useCheers } from '../cheers/use-cheers';
import { GROUP_PLACE_COPY } from '../group/strings';
import { useTokens } from '../styles/theme';
import { Button, ErrorState, LoadingState, OutOfDateNote, Text } from '../ui';
import type { ActionSheet } from './actions';
import { AnsweringLine } from './AnsweringLine';
import { ChatRow } from './ChatRow';
import { withSaved } from './merge';
import { CHAT_COPY } from './strings';
import type { Chat } from './use-chat';
import { chatRows, focusRow } from './view';

const LINE_LEVEL = 5;

/** Before the first page: loading, or why it failed with Try again; an empty chat's words. */
function PageState({ chat, empty }: { readonly chat: Chat; readonly empty: boolean }) {
  const { spacing } = useTokens();
  const { query } = chat;
  if (query.data === undefined && query.isError) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }
  if (query.data === undefined) return <LoadingState label={CHAT_COPY.loading} inline />;
  if (!empty) return null;
  return (
    <View style={{ gap: spacing.space1 }}>
      <Text level={3} weight={600}>
        {CHAT_COPY.empty}
      </Text>
      <Text level={LINE_LEVEL} tone="muted">
        {CHAT_COPY.emptyNote}
      </Text>
    </View>
  );
}

/** What the timeline reads of the group's query (useGroup). */
export type GroupRead = Readonly<{ isRefetchError: boolean }>;

export type ChatTimelineProps = Readonly<{
  /** Drawn first in what scrolls, or null. */
  head: ReactNode;
  chat: Chat;
  /** The group's own read: its failed refresh draws the out-of-date line too. */
  groupRead: GroupRead;
  /** The item a tap on a push named, until the timeline has scrolled to it; null otherwise. */
  focus: string | null;
  onFocused: () => void;
  onActions: (sheet: ActionSheet) => void;
}>;

export function ChatTimeline(props: ChatTimelineProps) {
  const { head, chat, groupRead, focus, onFocused, onActions } = props;
  const { spacing } = useTokens();
  const scroll = useRef<ScrollView>(null);
  const offsets = useRef<ReadonlyMap<string, number>>(new Map());
  const [now, setNow] = useState(() => new Date());
  useEffect(() => setNow(new Date()), [chat.timeline, chat.posts]);
  const items = useMemo(
    () => withSaved(chat.timeline, chat.posts.saved),
    [chat.timeline, chat.posts.saved],
  );
  const cheers = useCheers(chat.readNow, items);
  const rows = chatRows({
    ...chat.posts,
    items,
    now,
    polledFrom: chat.timeline.polledFrom,
    cheered: cheers.wanted,
  });
  const aim = focusRow(rows, focus);
  const goTo = (y: number) => {
    scroll.current?.scrollTo({ y, animated: true });
    onFocused();
  };
  const latestGoTo = useRef(goTo);
  latestGoTo.current = goTo;
  useEffect(() => {
    // when the aim changes and its row is already laid out; a row laid out later scrolls itself
    const y = aim === null ? undefined : offsets.current.get(aim);
    if (y !== undefined) latestGoTo.current(y);
  }, [aim]);
  const laidOut = (key: string) => (event: LayoutChangeEvent) => {
    const { y } = event.nativeEvent.layout;
    offsets.current = new Map([...offsets.current, [key, y]]);
    if (key === aim) goTo(y);
  };
  return (
    <ScrollView
      ref={scroll}
      style={styles.grow}
      contentContainerStyle={{ padding: spacing.space4, gap: spacing.space3 }}
      onContentSizeChange={() => {
        if (aim === null) scroll.current?.scrollToEnd({ animated: true });
      }}
      keyboardShouldPersistTaps="handled"
    >
      {head}
      {chat.older.more ? (
        <Button
          label={CHAT_COPY.older}
          variant="ghost"
          size="sm"
          onPress={chat.older.load}
          disabled={chat.older.loading}
        />
      ) : null}
      {groupRead.isRefetchError || chat.query.isRefetchError ? (
        <OutOfDateNote words={GROUP_PLACE_COPY.outOfDate} />
      ) : null}
      {chat.missing ? (
        <Text level={LINE_LEVEL} tone="muted">
          {CHAT_COPY.missing}
        </Text>
      ) : null}
      <PageState chat={chat} empty={rows.length === 0} />
      {rows.map((row) => (
        <View key={row.key} onLayout={laidOut(row.key)}>
          <ChatRow row={row} onRetry={chat.retry} onActions={onActions} onCheer={cheers.toggle} />
        </View>
      ))}
      <AnsweringLine coaches={chat.answering} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
});
