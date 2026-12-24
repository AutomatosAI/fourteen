// The frame of a screen with a message box at its foot (a private thread, the group chat): the
// safe area, and the whole screen lifted over the keyboard so the box stays in sight
// (KeyboardAvoidingView with the app's one behaviour, padding on both phones: Android draws edge to
// edge and its window does not resize, src/ui/use-keyboard-height.ts).
// The tab bar keeps the bottom edge on a tab's root. `width` says when it holds columns of its own
// (the iPad standard, T4).

import type { ReactNode } from 'react';
import { KeyboardAvoidingView, StyleSheet } from 'react-native';
import type { Edge } from 'react-native-safe-area-context';

import type { ContentWidth } from '../layout/measures';
import { Screen } from '../ui';
import { KEYBOARD_AVOIDING_BEHAVIOUR } from '../ui/use-keyboard-height';

const EDGES: readonly Edge[] = ['top', 'bottom', 'left', 'right'];

export type ChatFrameProps = {
  readonly children: ReactNode;
  readonly edges?: readonly Edge[];
  readonly width?: ContentWidth;
};

export function ChatFrame({ children, edges = EDGES, width = 'reading' }: ChatFrameProps) {
  return (
    <Screen edges={edges} width={width}>
      <KeyboardAvoidingView style={styles.grow} behavior={KEYBOARD_AVOIDING_BEHAVIOUR}>
        {children}
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
});
