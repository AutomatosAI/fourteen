// A private thread with one coach (C-14 Trainer thread, C-09 Auto private thread; US-113): the
// coach's name, "AI · private", the line that the group never sees it, the thread with its day
// lines, the reply streaming now, the pint button's quick replies under its first reply, and the
// message box. Every send goes through the turns (turns.ts), which screen it first
// (checkBeforeSend): a hit shows the safety card and keeps the text in the box. A refusal says why
// and keeps the text too; only a turn that started clears the box. A coach's reply that the
// stream's `end` named offers "Report this" (a long press, or its accessibility action), which
// opens the report sheet for that reply (src/reports); a reply with no id offers nothing. A
// finished reply of Trainer's offers "Make it a workout", and one of Chef's "Make it a recipe"
// (PRD-002): the ask screen opens with the reply's screened words and asks at once (src/book). The
// box is ThreadComposer.tsx: in Chef's thread, Add a photo while the server lets Chef read one
// (US-209); the picture goes with the words, and the thread keeps its id and shows it. In Auto's
// thread only, the way-out card may show under Auto's latest reply (src/way-out, PRD-003 US-306).
// Chef's thread also has "What can I cook from this?" (PRD-004 US-415, src/book/CookEntry.tsx). It is
// drawn as a pane: its own screen on a phone, and beside the coaches on a wide window
// (CoachesScreen.tsx).

import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { WeekBar } from '../coach-week/WeekBar';

import { paneHeader, type PaneBack } from '../layout/list-detail';
import { routes } from '../navigation/routes';
import { SafetyCard } from '../safety/SafetyCard';
import type { PhotoDraft } from '../photos/draft';
import { photoLabel } from '../photos/labels';
import { PhotoThumb } from '../photos/PhotoThumb';
import { usePhotoDraft } from '../photos/use-photo-draft';
import { useTokens } from '../styles/theme';
import { Button, Header, Pill, Text } from '../ui';
import { CoachBubble, DayLine, FixedLine, OwnBubble } from './Bubbles';
import type { Coach } from './coaches';
import { draftKey } from '../chat/drafts';
import { useDraft } from '../chat/use-draft';
import { refusalOf, type Refusal } from './refusals';
import { ThreadComposer } from './ThreadComposer';
import { COACH_NAME, THREAD_COPY } from './strings';
import { layOutOf, replyReportOf, threadRows, type ThreadRow } from './thread-view';
import { CookEntry } from '../book/CookEntry';
import { holdReply } from '../book/from-reply';
import { ASK_COPY } from '../book/strings';
import type { SendResult } from './turns';
import { useCoachThread } from './use-thread';
import { PINT_COPY } from '../pint/strings';
import { WayOutCard } from '../way-out/WayOutCard';
import { ReportSheet } from '../reports/ReportSheet';
import type { ReportTarget } from '../reports/schemas';
import { REPORT_COPY } from '../reports/strings';

const LINE_LEVEL = 5;
const NO_REPORT: ReportTarget = Object.freeze({ kind: 'item', itemId: '' });

const REPORT_ACTION = 'report';
const REPORT_ACTIONS = Object.freeze([{ name: REPORT_ACTION, label: REPORT_COPY.title }]);

/** "Make it a workout" or "Make it a recipe" under a finished reply of Trainer's or Chef's. */
function LayOut({ row, coach }: Pick<CoachReplyProps, 'row' | 'coach'>) {
  const router = useRouter();
  const wanted = layOutOf(row, coach);
  if (wanted === null) return null;
  const open = () => {
    holdReply(wanted);
    router.push(wanted.kind === 'workout' ? routes.askTrainer : routes.askChef);
  };
  return (
    <View style={styles.start}>
      <Button
        label={wanted.kind === 'workout' ? ASK_COPY.makeWorkout : ASK_COPY.makeRecipe}
        variant="outline"
        size="sm"
        onPress={open}
      />
    </View>
  );
}

/** A coach's reply; with an id, "Report this" on a long press and as its accessibility action. */
function CoachReply(props: CoachReplyProps) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space2 }}>
      <ReportableReply {...props} />
      <LayOut row={props.row} coach={props.coach} />
    </View>
  );
}

function ReportableReply({ row, name, coach, onReport }: CoachReplyProps) {
  const bubble = (
    <CoachBubble name={name} coach={coach} text={row.text} time={row.time} end={row.end} />
  );
  const target = replyReportOf(row, coach);
  if (target === null) return bubble;
  return (
    <Pressable
      onLongPress={() => onReport(target)}
      accessibilityLabel={THREAD_COPY.replyLabel(name, row.text, row.time)}
      accessibilityActions={REPORT_ACTIONS}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === REPORT_ACTION) onReport(target);
      }}
    >
      {bubble}
    </Pressable>
  );
}

type CoachReplyProps = {
  readonly row: Extract<ThreadRow, { kind: 'coach' }>;
  readonly name: string;
  readonly coach: Coach;
  readonly onReport: (target: ReportTarget) => void;
};

function Row({ row, name, coach, onQuick, onReport }: RowProps) {
  const { spacing } = useTokens();
  switch (row.kind) {
    case 'day':
      return <DayLine label={row.label} />;
    case 'person': {
      const { photo } = row;
      const media =
        photo === undefined ? undefined : (
          <PhotoThumb photo={photo} label={photoLabel(photo.alt, { name: null, you: true })} />
        );
      return <OwnBubble text={row.text} time={row.time} media={media} />;
    }
    case 'coach':
      return <CoachReply row={row} name={name} coach={coach} onReport={onReport} />;
    case 'tapped':
      return <FixedLine text={PINT_COPY.tapped} time={row.time} />;
    case 'held':
      return <FixedLine text={THREAD_COPY.heldBack} time={row.time} />;
    case 'safety':
      return <SafetyCard topic={row.topic} sent={false} />;
    default:
      return (
        <View style={[styles.wrap, { gap: spacing.space2 }]}>
          {PINT_COPY.quickReplies.map((words) => (
            <Pill key={words} label={words} selected={false} onPress={() => onQuick(words)} />
          ))}
        </View>
      );
  }
}

type RowProps = {
  readonly row: ThreadRow;
  readonly name: string;
  readonly coach: Coach;
  readonly onQuick: (text: string) => void;
  readonly onReport: (target: ReportTarget) => void;
};

function useSend(coach: Coach) {
  const thread = useCoachThread(coach);
  const [text, setText] = useDraft(draftKey({ kind: 'coach', coach }));
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [draft, setDraft] = usePhotoDraft();
  const [sending, setSending] = useState(false);
  const name = COACH_NAME[coach];
  const settle = (result: SendResult, sent: string, sentDraft: PhotoDraft | null) => {
    setSending(false);
    if (result.kind === 'sent') setText((current) => (current === sent ? '' : current));
    if (result.kind === 'sent' && sentDraft !== null) {
      setDraft((current) => (current === sentDraft ? null : current));
    }
    if (result.kind === 'refused') setRefusal(refusalOf(result.error, name));
    if (result.kind === 'busy')
      setRefusal({ words: THREAD_COPY.stillAnswering(name), tryAgain: false });
  };
  const send = (words: string) => {
    setRefusal(null);
    setSending(draft !== null);
    const sentDraft = draft;
    void thread
      .send(words, sentDraft ?? undefined)
      .then((result) => settle(result, words, sentDraft));
  };
  return { thread, text, setText, refusal, send, name, draft, setDraft, sending };
}

/** Chef's thread: "What can I cook from this?" (US-415), while the server lets Chef see a photo. */
function CookBar() {
  const { spacing } = useTokens();
  return (
    <View style={{ paddingHorizontal: spacing.space4, paddingTop: spacing.space2 }}>
      <CookEntry />
    </View>
  );
}

export type ThreadPaneProps = Readonly<{
  coach: Coach;
  back: PaneBack;
  /** Picks a coach beside the list, or none: the list's own setter. */
  onPick: (coach: Coach | null) => void;
}>;

export function ThreadPane({ coach, back, onPick }: ThreadPaneProps) {
  const { spacing } = useTokens();
  const { thread, text, setText, refusal, send, name, draft, setDraft, sending } = useSend(coach);
  const scroll = useRef<ScrollView>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => setNow(new Date()), [thread.entries, thread.turn]);
  const rows = threadRows({ ...thread.turn, entries: thread.entries, now });
  const [reporting, setReporting] = useState<ReportTarget | null>(null);
  const busy = thread.turn.reply !== null || !thread.ready || sending;
  // words typed or a photo held make this the coach picked, so a narrower window still shows them
  const holding = text !== '' || draft !== null;
  useEffect(() => {
    if (holding) onPick(coach);
  }, [holding, coach, onPick]);
  return (
    <>
      <Header title={name} {...paneHeader(back, routes.coaches, () => onPick(null))} />
      <View style={{ paddingHorizontal: spacing.space4, gap: spacing.space1 }}>
        <Text level={LINE_LEVEL} tone="muted">
          {THREAD_COPY.private}
        </Text>
        <Text level={LINE_LEVEL} tone="muted">
          {THREAD_COPY.privateLine}
        </Text>
      </View>
      <WeekBar coach={coach} />
      {coach === 'chef' ? <CookBar /> : null}
      <ScrollView
        ref={scroll}
        style={styles.grow}
        contentContainerStyle={{ padding: spacing.space4, gap: spacing.space3 }}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        keyboardShouldPersistTaps="handled"
      >
        {rows.length === 0 ? <FixedLine text={THREAD_COPY.empty(name)} /> : null}
        {rows.map((row) => (
          <Row
            key={row.key}
            row={row}
            name={name}
            coach={coach}
            onQuick={send}
            onReport={setReporting}
          />
        ))}
        {coach === 'auto' ? (
          <WayOutCard
            entries={thread.entries}
            passing={thread.turn.passing}
            streaming={thread.turn.reply !== null}
          />
        ) : null}
      </ScrollView>
      <ReportSheet
        visible={reporting !== null}
        target={reporting ?? NO_REPORT}
        onClose={() => setReporting(null)}
      />
      <ThreadComposer
        coach={coach}
        name={name}
        text={text}
        onChangeText={setText}
        onSend={send}
        busy={busy}
        refusal={refusal}
        draft={draft}
        onDraft={setDraft}
        sending={sending}
      />
    </>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  start: { alignSelf: 'flex-start' },
});
