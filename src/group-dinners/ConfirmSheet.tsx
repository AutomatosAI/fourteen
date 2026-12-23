// A question before something is replaced or taken back: its title, what it does, yes and no. The
// question is drawn on its own too, for a sheet that shows more than the question.

import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, Sheet, Text } from '../ui';

export type QuestionProps = Readonly<{
  title: string;
  body: string;
  confirm: string;
  cancel: string;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}>;

export function Question(props: QuestionProps) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {props.title}
      </Text>
      <Text level={4}>{props.body}</Text>
      <Button label={props.confirm} onPress={props.onConfirm} busy={props.busy} fullWidth />
      <Button label={props.cancel} variant="ghost" onPress={props.onClose} fullWidth />
    </View>
  );
}

export function ConfirmSheet({ open, ...question }: QuestionProps & Readonly<{ open: boolean }>) {
  return (
    <Sheet visible={open} onClose={question.onClose}>
      <Question {...question} />
    </Sheet>
  );
}
