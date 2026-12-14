// The confirm sheet for removing a person (US-120), the owner's: "Remove {Name}? They can't join
// this group again.", then Remove or Cancel. A refusal keeps the sheet open and says why. It takes
// what it needs as props; Group settings' "Remove a person" opens it (wired there).

import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, Sheet, Text, useAnnounce } from '../ui';
import { LEAVING_COPY } from './strings';
import { leavingRefusal } from './words';

export type RemoveSheetProps = Readonly<{
  visible: boolean;
  /** The person's display name in the group. */
  name: string;
  onConfirm: () => void;
  onClose: () => void;
  busy: boolean;
  error: unknown;
}>;

export function RemoveSheet(props: RemoveSheetProps) {
  const { spacing } = useTokens();
  const problem = props.error === null ? null : leavingRefusal(props.error);
  useAnnounce(problem);
  return (
    <Sheet visible={props.visible} onClose={props.onClose}>
      <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
        <Text variant="title" level={3} accessibilityRole="header">
          {LEAVING_COPY.removeTitle(props.name)}
        </Text>
        <Text level={4}>{LEAVING_COPY.removeBody}</Text>
        {problem === null ? null : (
          <Text level={4} tone="danger" accessibilityLiveRegion="polite">
            {problem}
          </Text>
        )}
        <Button label={LEAVING_COPY.remove} onPress={props.onConfirm} busy={props.busy} fullWidth />
        <Button label={LEAVING_COPY.cancel} variant="ghost" onPress={props.onClose} fullWidth />
      </View>
    </Sheet>
  );
}
