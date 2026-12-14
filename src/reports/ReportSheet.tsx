// The report sheet (US-120): the five reasons in plain words, an optional note (500 characters,
// counted), Send, and under it "Reports go to us, not to the group.". Both answers of a sent
// report say "Thanks. We'll look at it."; a limit says to try again later; any other failure keeps
// the sheet and what was typed (sheet.ts). It takes its target as a prop: the long press on a group
// message and "Report this" on a coach's reply open it (wired there).

import Check from 'lucide-react-native/icons/check';
import { useReducer } from 'react';
import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { ICON_STROKE } from '../ui/paint';
import { Button, ListRow, Sheet, Text, TextField, useAnnounce } from '../ui';
import { useSendReport } from './use-report';
import { NOTE_MOST, REPORT_REASONS, type ReportTarget } from './schemas';
import {
  canSend,
  noteCount,
  REPORT_SHEET_FIRST,
  reportSheet,
  type ReportSheetState,
} from './sheet';
import { REASON_WORDS, REPORT_COPY } from './strings';

export type ReportSheetProps = Readonly<{
  visible: boolean;
  target: ReportTarget;
  onClose: () => void;
}>;

const LINE_LEVEL = 4;
const TICK_SIZE = 20;

function Thanks({ onClose }: { readonly onClose: () => void }) {
  useAnnounce(REPORT_COPY.thanks);
  return (
    <>
      <Text level={3} accessibilityLiveRegion="polite">
        {REPORT_COPY.thanks}
      </Text>
      <Button label={REPORT_COPY.close} onPress={onClose} fullWidth />
    </>
  );
}

function Form(props: {
  readonly state: ReportSheetState;
  readonly dispatch: (event: Parameters<typeof reportSheet>[1]) => void;
  readonly onSend: () => void;
  readonly onClose: () => void;
}) {
  const { state, dispatch } = props;
  const { colours } = useTokens();
  useAnnounce(state.problem);
  const tick = <Check size={TICK_SIZE} color={colours.foreground} strokeWidth={ICON_STROKE} />;
  return (
    <>
      <Text variant="eyebrow" tone="muted">
        {REPORT_COPY.reasonsLabel}
      </Text>
      {REPORT_REASONS.map((reason) => (
        <ListRow
          key={reason}
          title={REASON_WORDS[reason]}
          selected={state.reason === reason}
          trailing={state.reason === reason ? tick : <View />}
          onPress={() => dispatch({ type: 'pick', reason })}
        />
      ))}
      <TextField
        label={REPORT_COPY.noteLabel}
        value={state.note}
        onChangeText={(note) => dispatch({ type: 'type', note })}
        maxLength={NOTE_MOST}
        multiline
        helper={noteCount(state.note)}
      />
      {state.problem === null ? null : (
        <Text level={LINE_LEVEL} tone="danger" accessibilityLiveRegion="polite">
          {state.problem}
        </Text>
      )}
      <Button
        label={REPORT_COPY.send}
        onPress={props.onSend}
        disabled={!canSend(state)}
        busy={state.phase === 'sending'}
        fullWidth
      />
      <Text level={LINE_LEVEL} tone="muted">
        {REPORT_COPY.goesTo}
      </Text>
      <Button label={REPORT_COPY.cancel} variant="ghost" onPress={props.onClose} fullWidth />
    </>
  );
}

function Body({ target, onClose }: Omit<ReportSheetProps, 'visible'>) {
  const { spacing } = useTokens();
  const [state, dispatch] = useReducer(reportSheet, REPORT_SHEET_FIRST);
  const send = useSendReport();
  const onSend = () => {
    if (!canSend(state) || state.reason === null) return;
    dispatch({ type: 'send' });
    send.mutate(
      { target, reason: state.reason, note: state.note },
      {
        onSuccess: () => dispatch({ type: 'sent' }),
        onError: (error) => dispatch({ type: 'refused', error }),
      },
    );
  };
  return (
    <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {REPORT_COPY.title}
      </Text>
      {state.phase === 'sent' ? (
        <Thanks onClose={onClose} />
      ) : (
        <Form state={state} dispatch={dispatch} onSend={onSend} onClose={onClose} />
      )}
    </View>
  );
}

export function ReportSheet({ visible, target, onClose }: ReportSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      {visible ? <Body target={target} onClose={onClose} /> : null}
    </Sheet>
  );
}
