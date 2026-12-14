// The message box (C-14, C-10, Components 2): the field ("Message {name}") and Send. No camera and
// no attachment in version 1. The text is the caller's: a refusal never empties it, and only a
// send the caller says went clears it. What a screen adds above the field (the mention list, a
// refusal's words) comes in as children.

import SendHorizontal from 'lucide-react-native/icons/send-horizontal';
import type { ReactNode } from 'react';
import { StyleSheet, View, type TextInputProps } from 'react-native';

import { useTokens } from '../styles/theme';
import { IconButton, TextField } from '../ui';
import { THREAD_COPY } from './strings';

/** The most a message holds (docs/api.md: 2,000 characters). */
export const MESSAGE_MOST = 2_000;

export type ComposerProps = {
  readonly placeholder: string;
  readonly value: string;
  readonly onChangeText: (text: string) => void;
  readonly onSend: () => void;
  readonly busy?: boolean;
  readonly onSelectionChange?: TextInputProps['onSelectionChange'];
  readonly children?: ReactNode;
};

export function Composer(props: ComposerProps) {
  const { colours, spacing } = useTokens();
  const empty = props.value.trim() === '';
  return (
    <View
      style={{
        gap: spacing.space2,
        padding: spacing.space3,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colours.border,
        backgroundColor: colours.background,
      }}
    >
      {props.children}
      <View style={[styles.row, { gap: spacing.space2 }]}>
        <View style={styles.grow}>
          <TextField
            label={props.placeholder}
            hideLabel
            placeholder={props.placeholder}
            value={props.value}
            onChangeText={props.onChangeText}
            onSelectionChange={props.onSelectionChange}
            maxLength={MESSAGE_MOST}
            multiline
          />
        </View>
        <IconButton
          icon={SendHorizontal}
          accessibilityLabel={THREAD_COPY.send}
          onPress={props.onSend}
          disabled={empty || props.busy === true}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  grow: { flex: 1 },
});
