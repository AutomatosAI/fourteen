// The group chat (C-10, C-11; US-112, US-114): the Group place's root. The header: the group's
// name, the members' initials, "{n} friends · Auto, Trainer, Chef" and Group settings. The
// timeline (use-chat.ts, view.ts): "Show earlier" at its top while there is more, the out-of-date
// line after a failed refresh, the line for messages that could not be read. The message box:
// typing `@` opens "Mention someone"; a post clears the box at once and shows as sending, so its
// text is never lost (a failure keeps it as "Not sent" with Try again), and a refusal says why.

import { useRouter } from 'expo-router';
import Settings from 'lucide-react-native/icons/settings';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ChatFrame } from '../coaches/ChatFrame';
import { Composer } from '../coaches/Composer';
import { refusalOf, type Refusal } from '../coaches/refusals';
import { COACH_NAME } from '../coaches/strings';
import { GroupStates } from '../group/GroupStates';
import { Initials } from '../group/Initials';
import type { Group } from '../group/schemas';
import { GROUP_PLACE_COPY } from '../group/strings';
import { useGroup } from '../group/use-group';
import { routes } from '../navigation/routes';
import { PLACE_COPY } from '../places/strings';
import { TAB_SCREEN_EDGES } from '../shell/tabs';
import { useTokens } from '../styles/theme';
import { Button, ErrorState, Header, LoadingState, OutOfDateNote, Text, useAnnounce } from '../ui';
import { ChatRow } from './ChatRow';
import { withSaved } from './merge';
import { MentionList } from './MentionList';
import {
  mentionOptions,
  mentionQuery,
  mentionsOf,
  optionsFor,
  pick,
  type Held,
  type MentionOption,
} from './mentions';
import type { Mention } from './schemas';
import { CHAT_COPY } from './strings';
import { useChat, type Chat } from './use-chat';
import { chatRows } from './view';

const LINE_LEVEL = 5;

function ChatHead({ group }: { readonly group: Group }) {
  const { spacing } = useTokens();
  const friends = group.members.filter((member) => !member.you).length;
  return (
    <View style={{ paddingHorizontal: spacing.space4, gap: spacing.space2 }}>
      <Initials names={group.members.map((member) => member.displayName)} />
      <Text level={LINE_LEVEL} tone="muted">
        {CHAT_COPY.friends(friends)}
      </Text>
    </View>
  );
}

/** Whom a refusal's words name: the first coach the post mentioned, Auto when none. */
function coachNamed(mentions: readonly Mention[]): string {
  const coach = mentions.find((mention) => mention.type === 'coach');
  return COACH_NAME[coach?.type === 'coach' ? coach.coach : 'auto'];
}

function useBox(chat: Chat, group: Group) {
  const [text, setText] = useState('');
  const [cursor, setCursor] = useState(0);
  const [held, setHeld] = useState<readonly Held[]>([]);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const options = useMemo(() => mentionOptions(group.members), [group.members]);
  const query = mentionQuery(text, cursor);
  const shown = query === null ? [] : optionsFor(options, query);
  const onPick = (option: MentionOption) => {
    const picked = pick(text, cursor, option, held);
    setText(picked.text);
    setCursor(picked.cursor);
    setHeld(picked.held);
  };
  const send = () => {
    const mentions = mentionsOf(text, held);
    setRefusal(null);
    setText('');
    setHeld([]);
    setCursor(0);
    void chat.post(text, mentions).then((result) => {
      if (result.kind === 'notSent') setRefusal(refusalOf(result.error, coachNamed(mentions)));
    });
  };
  return { text, setText, setCursor, shown, onPick, send, refusal };
}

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

function Timeline({ chat, stale }: { readonly chat: Chat; readonly stale: boolean }) {
  const { spacing } = useTokens();
  const scroll = useRef<ScrollView>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => setNow(new Date()), [chat.timeline, chat.posts]);
  const items = useMemo(
    () => withSaved(chat.timeline, chat.posts.saved),
    [chat.timeline, chat.posts.saved],
  );
  const rows = chatRows({
    ...chat.posts,
    items,
    now,
    stopped: chat.posts.stopped,
    polledFrom: chat.timeline.polledFrom,
  });
  return (
    <ScrollView
      ref={scroll}
      style={styles.grow}
      contentContainerStyle={{ padding: spacing.space4, gap: spacing.space3 }}
      onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
      keyboardShouldPersistTaps="handled"
    >
      {chat.older.more ? (
        <Button
          label={CHAT_COPY.older}
          variant="ghost"
          size="sm"
          onPress={chat.older.load}
          disabled={chat.older.loading}
        />
      ) : null}
      {stale || chat.query.isRefetchError ? (
        <OutOfDateNote words={GROUP_PLACE_COPY.outOfDate} />
      ) : null}
      {chat.missing ? (
        <Text level={LINE_LEVEL} tone="muted">
          {CHAT_COPY.missing}
        </Text>
      ) : null}
      <PageState chat={chat} empty={rows.length === 0} />
      {rows.map((row) => (
        <ChatRow key={row.key} row={row} onRetry={chat.retry} />
      ))}
    </ScrollView>
  );
}

function GroupChat({ group, stale }: { readonly group: Group; readonly stale: boolean }) {
  const chat = useChat();
  const box = useBox(chat, group);
  useAnnounce(box.refusal?.words, box.refusal !== null);
  return (
    <>
      <ChatHead group={group} />
      <Timeline chat={chat} stale={stale} />
      <Composer
        placeholder={CHAT_COPY.messageTo(group.name)}
        value={box.text}
        onChangeText={box.setText}
        onSelectionChange={(event) => box.setCursor(event.nativeEvent.selection.end)}
        onSend={box.send}
      >
        <MentionList options={box.shown} onPick={box.onPick} />
        {box.refusal === null ? null : (
          <Text level={LINE_LEVEL} tone="danger" accessibilityLiveRegion="polite">
            {box.refusal.words}
          </Text>
        )}
      </Composer>
    </>
  );
}

export function ChatScreen() {
  const router = useRouter();
  const query = useGroup();
  const group = query.data;
  const settings = {
    icon: Settings,
    accessibilityLabel: CHAT_COPY.settings,
    onPress: () => router.push(routes.groupSettings),
  };
  return (
    <ChatFrame edges={TAB_SCREEN_EDGES}>
      <Header
        title={group?.name ?? PLACE_COPY.group.label}
        root
        actions={group === undefined ? [] : [settings]}
      />
      {group === undefined ? (
        <GroupStates query={query} />
      ) : (
        <GroupChat group={group} stale={query.isRefetchError} />
      )}
    </ChatFrame>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
});
