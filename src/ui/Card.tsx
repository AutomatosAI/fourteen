// A card: --card ground, 1 pt --border, and the look's depth (tokens/depth.ts): raised off the page
// in a dark look (a soft drop and a highlight inside its top edge), the hairline shadow in a light
// one; a pressed card sinks. 8 pt radius (board and needs cards) or 10 (panels). Pressable cards
// take the hover look while pressed and must say what they open.
// A5: the dress paints it (Fourteen's one look, src/styles/dress). A header is the panel's header
// row, its label on the left and a value on the right, in the scale's eyebrow. Buttons inside know
// they are in a panel. A pressable card is one button to VoiceOver,
// so what a control inside it does is also offered as the card's own action (a board card's Try
// again, PRD-268).

import type { ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { POINTER } from '../layout/pointer';
import type { Dress } from '../styles/dress/dress';
import { InPanelContext, useDress } from '../styles/dress/use-dress';
import { useStyle, useTokens } from '../styles/theme';
import type { SpaceName, Tokens } from '../styles/tokens';
import { Text } from './Text';
import { dressedPanelPaint, panelHeaderStyle } from './dressed';

export type CardHeader = { readonly label: string; readonly value?: string };

type CardBase = {
  readonly children: ReactNode;
  readonly padding?: SpaceName;
  readonly radius?: 'card' | 'panel';
  readonly style?: StyleProp<ViewStyle>;
  /** A selected or live card (HUD: the 1.5 pt accent line and a soft glow). */
  readonly selected?: boolean;
  /** The panel's header row: its label, and a value on the right. */
  readonly header?: CardHeader;
};

export type CardProps = CardBase &
  (
    | { readonly onPress?: undefined; readonly accessibilityLabel?: string }
    | {
        readonly onPress: () => void;
        readonly accessibilityLabel: string;
        readonly accessibilityHint?: string;
        /** What a control inside the card does, offered as the card's own VoiceOver action. */
        readonly accessibilityActions?: readonly AccessibilityActionInfo[];
        readonly onAccessibilityAction?: (event: AccessibilityActionEvent) => void;
      }
  );

type FrameInput = {
  readonly padding: SpaceName;
  readonly radius: 'card' | 'panel';
  readonly pressed: boolean;
  readonly selected: boolean;
};

function frame(tokens: Tokens, dress: Dress, input: FrameInput) {
  const tone = dressedPanelPaint(dress, { pressed: input.pressed, selected: input.selected });
  return {
    padding: tokens.spacing[input.padding],
    borderRadius: tokens.radii[input.radius],
    backgroundColor: tone.background,
    borderColor: tone.border,
    borderWidth: tone.borderWidth,
    boxShadow: tone.glow ?? (input.pressed ? tokens.depth.raisedPressed : tokens.depth.raised),
  };
}

function PanelHeader({ label, value }: CardHeader) {
  const style = useStyle();
  const face = panelHeaderStyle(style);
  const { spacing } = style.tokens;
  return (
    <View style={[styles.header, { gap: spacing.space3, marginBottom: spacing.space4 }]}>
      <Text tone="muted" accessibilityRole="header" style={[face, styles.headerLabel]}>
        {label}
      </Text>
      {value === undefined ? null : <Text style={face}>{value}</Text>}
    </View>
  );
}

function CardBody({ children, header }: Pick<CardBase, 'children' | 'header'>) {
  return (
    <InPanelContext.Provider value>
      {header ? <PanelHeader {...header} /> : null}
      {children}
    </InPanelContext.Provider>
  );
}

export function Card(props: CardProps) {
  const { children, padding = 'space5', radius = 'card', style, selected = false, header } = props;
  const tokens = useTokens();
  const dress = useDress();
  const body = <CardBody header={header}>{children}</CardBody>;
  if (props.onPress === undefined) {
    return (
      <View
        style={[frame(tokens, dress, { padding, radius, pressed: false, selected }), style]}
        accessibilityLabel={props.accessibilityLabel}
      >
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel}
      accessibilityHint={props.accessibilityHint}
      accessibilityActions={props.accessibilityActions}
      onAccessibilityAction={props.onAccessibilityAction}
      accessibilityState={selected ? { disabled: false, selected } : { disabled: false }}
      style={({ pressed }) => [
        POINTER,
        frame(tokens, dress, { padding, radius, pressed, selected }),
        style,
      ]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  headerLabel: { flexShrink: 1 },
});
