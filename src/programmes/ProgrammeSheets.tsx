// The two things a programme's page asks before it does them (PRD-004 US-411, US-412): a session a
// step back, and the programme deleted. Each says what goes, and changes nothing until it is said.

import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, Sheet, Text } from '../ui';

export type AskFirstProps = Readonly<{
  open: boolean;
  title: string;
  body: string;
  confirm: string;
  cancel: string;
  onConfirm: () => void;
  onClose: () => void;
}>;

export function AskFirst({
  open,
  title,
  body,
  confirm,
  cancel,
  onConfirm,
  onClose,
}: AskFirstProps) {
  const { spacing } = useTokens();
  return (
    <Sheet visible={open} onClose={onClose}>
      <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
        <Text variant="title" level={3} accessibilityRole="header">
          {title}
        </Text>
        <Text level={4}>{body}</Text>
        <Button label={confirm} onPress={onConfirm} fullWidth />
        <Button label={cancel} variant="ghost" onPress={onClose} fullWidth />
      </View>
    </Sheet>
  );
}
