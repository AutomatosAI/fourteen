// The frame every first-run and onboarding step is drawn in (C-01 to C-05): a bar with Back and no
// title, an optional step line ("Step 1 of 3"), the step's large title and its lead, the content,
// then the main action at the foot. It scrolls, and lifts over the keyboard on both phones.

import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import type { ContentWidth } from '../layout/measures';
import { useTokens } from '../styles/theme';
import { Header, KeyboardLift, Screen, Text } from '../ui';

const TITLE_LEVEL = 1;
const LEAD_LEVEL = 1;
/** The bar shows no title of its own: the step's large title is in the content. */
const NO_BAR_TITLE = Object.freeze({ gone: false });

export type FlowScreenProps = {
  readonly title: string;
  readonly lead?: string;
  /** "Step 1 of 3", over the title. */
  readonly step?: string;
  /** Draws Back; a step with nothing behind it (the gate's own steps) leaves it out. */
  readonly back?: boolean;
  /** Where Back goes when nothing is behind this screen. */
  readonly backFallback?: string;
  /** Back to an earlier step drawn by the same route (Start a group's steps). */
  readonly onBack?: () => void;
  readonly children?: ReactNode;
  /** The main action and anything under it, at the foot. */
  readonly footer?: ReactNode;
  /** How wide the step gets from medium up: a form's, unless it is mostly words or lists. */
  readonly width?: ContentWidth;
};

export function FlowScreen({
  title,
  lead,
  step,
  back = true,
  backFallback,
  onBack,
  children,
  footer,
  width = 'form',
}: FlowScreenProps) {
  const { spacing } = useTokens();
  return (
    <Screen width={width}>
      {back ? (
        <Header
          title={title}
          collapsing={NO_BAR_TITLE}
          backFallback={backFallback}
          onBack={onBack}
        />
      ) : null}
      <KeyboardLift>
        <ScrollView
          contentContainerStyle={[styles.content, { padding: spacing.space4, gap: spacing.space6 }]}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          <View style={{ gap: spacing.space2 }}>
            {step ? <Text variant="eyebrow">{step}</Text> : null}
            <Text variant="title" level={TITLE_LEVEL} accessibilityRole="header">
              {title}
            </Text>
            {lead ? (
              <Text level={LEAD_LEVEL} tone="muted">
                {lead}
              </Text>
            ) : null}
          </View>
          {children}
          <View style={styles.spacer} />
          {footer ? <View style={{ gap: spacing.space3 }}>{footer}</View> : null}
        </ScrollView>
      </KeyboardLift>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1 },
  spacer: { flexGrow: 1 },
});
