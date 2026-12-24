// The group chat (C-10, C-11; US-112, US-114, US-116, US-120): the Group place's root. The header:
// the group's name, the members' initials, "{n} friends · Auto, Trainer, Chef" (the coaches the
// server has, PRD-003 US-304), the "Muted" chip while the person has muted the group, and Group
// settings. The timeline (ChatTimeline.tsx). A long
// press on a friend's or a coach's message opens its actions (MessageActions.tsx: Report, Block);
// after a block the timeline starts again from its newest page. While it is on screen a push
// about this group shows no banner and makes it read again at once (src/push/on-screen.ts); a tap
// on a push opens it at the item named (`tap`). Once the person has posted, the app's one ask for
// notifications may show (ChatAsk.tsx). The message box: typing `@` opens "Mention someone"; a
// post clears the box at once and shows as sending, so its text is never lost (a failure keeps it
// as "Not sent" with Try again), and a refusal says why. Add a photo (US-209): the sheet, then the
// photo's preview, its words and Remove above the box (use-photo-box.ts). With two or more groups
// (PRD-003 US-301) the bar says "Group" and the switcher under it names the group on screen
// (src/group/GroupSwitcher.tsx); the chat is drawn afresh for each group, and while it is on
// screen its mark is the last one this phone saw (no dot). On a wide window (the iPad standard, T4)
// the group's week and dinners stand beside the chat (GroupAside.tsx).

import { useRouter } from 'expo-router';
import Settings from 'lucide-react-native/icons/settings';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { ChatFrame } from '../coaches/ChatFrame';
import { Composer } from '../coaches/Composer';
import { refusalOf, type Refusal } from '../coaches/refusals';
import { COACH_NAME } from '../coaches/strings';
import { useCoachRoster } from '../coaches/use-roster';
import { GroupStates } from '../group/GroupStates';
import { Initials } from '../group/Initials';
import type { Group } from '../group/schemas';
import { GroupGoal } from '../goal/GoalBar';
import { PlaceCard } from '../group-dinners/PlaceCard';
import { GroupSwitcher } from '../group/GroupSwitcher';
import { useGroup } from '../group/use-group';
import { useChatSeen, useMyGroups } from '../group/use-on-screen';
import { routes } from '../navigation/routes';
import { PLACE_COPY } from '../places/strings';
import { TAB_SCREEN_EDGES } from '../shell/tabs';
import { useTokens } from '../styles/theme';
import { showChat } from '../push/on-screen';
import { useMuted } from '../push/use-notifications';
import { TwoColumns } from '../layout/TwoColumns';
import { useWidthClass } from '../layout/use-layout';
import { Chip, Header, Text, useAnnounce } from '../ui';
import { isLargeText } from '../ui/large-text';
import { NO_SHEET, type ActionSheet } from './actions';
import { ChatAsk } from './ChatAsk';
import { ChatTimeline, type GroupRead } from './ChatTimeline';
import { draftKey } from './drafts';
import { GroupAside, useGroupAsideOffered } from './GroupAside';
import { MentionList } from './MentionList';
import { MessageActions } from './MessageActions';
import {
  mentionOptions,
  mentionQuery,
  mentionsOf,
  optionsFor,
  pick,
  type Held,
  type MentionOption,
} from './mentions';
import type { ChatTap } from './params';
import { hasPosted, markPosted } from './posted';
import type { Mention } from './schemas';
import { CHAT_COPY } from './strings';
import { AddPhotoSheet } from '../photos/AddPhotoSheet';
import { PhotoDraftCard } from '../photos/PhotoDraftCard';
import { useChat, type Chat } from './use-chat';
import { useLineRefresh } from './use-line-refresh';
import { useDraft } from './use-draft';
import { usePhotoBox, type PhotoBox } from './use-photo-box';

const LINE_LEVEL = 5;

function ChatHead({ group }: { readonly group: Group }) {
  const { spacing } = useTokens();
  const { muted } = useMuted();
  const roster = useCoachRoster();
  const friends = group.members.filter((member) => !member.you).length;
  return (
    <View style={{ paddingHorizontal: spacing.space4, gap: spacing.space2 }}>
      <Initials names={group.members.map((member) => member.displayName)} />
      <View style={[styles.row, { gap: spacing.space2 }]}>
        <Text level={LINE_LEVEL} tone="muted">
          {CHAT_COPY.friends(
            friends,
            roster.map((coach) => COACH_NAME[coach]),
          )}
        </Text>
        {muted === true ? <Chip label={CHAT_COPY.muted} tone="muted" /> : null}
      </View>
      <GroupGoal compact />
    </View>
  );
}

/** Whom a refusal's words name: the first coach the post mentioned, Auto when none. */
function coachNamed(mentions: readonly Mention[]): string {
  const coach = mentions.find((mention) => mention.type === 'coach');
  return COACH_NAME[coach?.type === 'coach' ? coach.coach : 'auto'];
}

function useBox(chat: Chat, group: Group, photo: PhotoBox) {
  const [text, setText] = useDraft(draftKey({ kind: 'group', groupId: group.id }));
  const [cursor, setCursor] = useState(0);
  const [held, setHeld] = useState<readonly Held[]>([]);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [posted, setPosted] = useState(hasPosted);
  const roster = useCoachRoster();
  const options = useMemo(() => mentionOptions(group.members, roster), [group.members, roster]);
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
    const picture = photo.take(mentions);
    setRefusal(null);
    setText('');
    setHeld([]);
    setCursor(0);
    void chat.post(text, mentions, picture).then((result) => {
      if (result.kind === 'notSent') setRefusal(refusalOf(result.error, coachNamed(mentions)));
      if (result.kind === 'posted') {
        markPosted();
        setPosted(true);
      }
    });
  };
  return { text, setText, setCursor, shown, onPick, send, refusal, posted };
}

/** Tells the push handling this group's chat is on screen (no banner, read again at once). */
function useShownToPushes(groupId: string, chat: Chat): void {
  const { onScreen, readNow } = chat;
  useEffect(
    () => (onScreen ? showChat({ groupId, readNow }) : undefined),
    [onScreen, groupId, readNow],
  );
}

/** A tap on a push: read again at once, and aim at the item it names until it is in view. */
function useTapFocus(tap: ChatTap | null, readNow: () => void) {
  const [focus, setFocus] = useState<string | null>(null);
  const at = tap?.at ?? null;
  const itemId = tap?.itemId ?? null;
  useEffect(() => {
    if (at === null) return;
    setFocus(itemId);
    readNow();
  }, [at, itemId, readNow]);
  return { focus, clear: () => setFocus(null) };
}

type GroupChatProps = Readonly<{ group: Group; groupRead: GroupRead; tap: ChatTap | null }>;

function GroupChat({ group, groupRead, tap }: GroupChatProps) {
  const chat = useChat();
  const photo = usePhotoBox();
  const box = useBox(chat, group, photo);
  const [sheet, setSheet] = useState<ActionSheet>(NO_SHEET);
  const focus = useTapFocus(tap, chat.readNow);
  const large = isLargeText(useWindowDimensions().fontScale);
  useShownToPushes(group.id, chat);
  useChatSeen(group.id, chat.onScreen);
  useLineRefresh(group.id, chat.timeline.items);
  useAnnounce(box.refusal?.words, box.refusal !== null);
  const send = () => {
    focus.clear();
    box.send();
  };
  return (
    <>
      <ChatHead group={group} />
      {large ? null : <PlaceCard />}
      <ChatTimeline
        // a fixed row over the chat would leave no room for the messages at a large text size
        head={large ? <PlaceCard inChat /> : null}
        chat={chat}
        groupRead={groupRead}
        focus={focus.focus}
        onFocused={focus.clear}
        onActions={setSheet}
      />
      <ChatAsk posted={box.posted} />
      <MessageActions sheet={sheet} onSheet={setSheet} onBlocked={() => void chat.readNewest()} />
      <AddPhotoSheet visible={photo.adding} onClose={photo.close} onDraft={photo.picked} />
      <Composer
        place="group"
        placeholder={CHAT_COPY.messageTo(group.name)}
        value={box.text}
        onChangeText={box.setText}
        onSelectionChange={(event) => box.setCursor(event.nativeEvent.selection.end)}
        onSend={send}
        onAddPhoto={photo.open}
        attached={photo.draft !== null}
        most={photo.most}
      >
        <MentionList options={box.shown} onPick={box.onPick} />
        {photo.draft === null ? null : (
          <PhotoDraftCard
            draft={photo.draft}
            onChange={photo.setDraft}
            onRemove={() => photo.setDraft(null)}
          />
        )}
        {box.refusal === null ? null : (
          <Text level={LINE_LEVEL} tone="danger" accessibilityLiveRegion="polite">
            {box.refusal.words}
          </Text>
        )}
      </Composer>
    </>
  );
}

/** With several groups the bar says "Group" and the switcher names the one on screen. */
function titleOf(group: Group | undefined, several: boolean): string {
  return several || group === undefined ? PLACE_COPY.group.label : group.name;
}

export function ChatScreen({ tap = null }: { readonly tap?: ChatTap | null }) {
  const router = useRouter();
  const query = useGroup();
  const group = query.data;
  const { several } = useMyGroups();
  const wide = useWidthClass() === 'wide';
  const offered = useGroupAsideOffered();
  const aside = offered && group !== undefined ? <GroupAside key={group.id} /> : null;
  const settings = {
    icon: Settings,
    accessibilityLabel: CHAT_COPY.settings,
    onPress: () => router.push(routes.groupSettings),
  };
  const chat = (
    <>
      <Header
        title={titleOf(group, several)}
        root
        actions={group === undefined ? [] : [settings]}
      />
      <GroupSwitcher />
      {group === undefined ? (
        <GroupStates query={query} />
      ) : (
        <GroupChat key={group.id} group={group} groupRead={query} tap={tap} />
      )}
    </>
  );
  return (
    <ChatFrame edges={TAB_SCREEN_EDGES} width={wide && aside !== null ? 'full' : 'reading'}>
      <TwoColumns narrow="first" first={chat} second={aside} />
    </ChatFrame>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
});
