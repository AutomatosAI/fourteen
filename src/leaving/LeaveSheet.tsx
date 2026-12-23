// The confirm sheet for leaving the group (US-119): the words for who is asking (words.ts), then
// Leave or Cancel. A refusal keeps the sheet open and says why. It takes what it needs as props;
// Group settings' "Leave the group" row opens it (wired there).

import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, Sheet, Text, useAnnounce } from '../ui';
import { WatchClearedLine } from '../watch/WatchWords';
import { LEAVING_COPY } from './strings';
import { leaveWords, leavingRefusal, type LeaveAsker } from './words';

export type LeaveSheetProps = Readonly<{
  visible: boolean;
  groupName: string;
  asker: LeaveAsker;
  /** The person is in no other group, so with this one the watch is cleared. */
  only: boolean;
  onConfirm: () => void;
  onClose: () => void;
  busy: boolean;
  /** The last try's failure, or null. */
  error: unknown;
}>;

export function LeaveSheet(props: LeaveSheetProps) {
  const { spacing } = useTokens();
  const problem = props.error === null ? null : leavingRefusal(props.error);
  useAnnounce(problem);
  return (
    <Sheet visible={props.visible} onClose={props.onClose}>
      <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
        <Text variant="title" level={3} accessibilityRole="header">
          {LEAVING_COPY.leaveTitle(props.groupName)}
        </Text>
        <Text level={4}>{leaveWords(props.asker)}</Text>
        {props.only ? <WatchClearedLine /> : null}
        {problem === null ? null : (
          <Text level={4} tone="danger" accessibilityLiveRegion="polite">
            {problem}
          </Text>
        )}
        <Button label={LEAVING_COPY.leave} onPress={props.onConfirm} busy={props.busy} fullWidth />
        <Button label={LEAVING_COPY.cancel} variant="ghost" onPress={props.onClose} fullWidth />
      </View>
    </Sheet>
  );
}
