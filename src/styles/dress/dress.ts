// The dress (D-ONE-SET, PRD-001 §4.6): what the shared primitives wear, pure: the panel (a card),
// the status (a dot and a word), the button (radius, height, label face, case and tracking), the
// small label, the filter pill, a list's rows and rules, the radii, the sheet's top, the ground
// behind the screen and the paints. The least a button and a filter pill are tall are the style's
// control sizes (tokens/controls.ts, rule 3.5). src/ui reads it through useDress() (use-dress.ts)
// and src/ui/dressed.ts. The template dressed five styles here; Fourteen wears the template's plain
// dress (its Studio one) on its own tokens: label in the design's mono label face, buttons in its
// headline.

import type { FontWeight } from '../fonts';
import type { Layout, ResolvedStyle } from '../provider/resolve';
import type { StyleRadii } from '../tokens/radii';
import type { SpaceName } from '../tokens/types';
import { GRABBER } from '../../ui/overlay';
import { MIN_TOUCH } from '../../ui/paint';
import { HAIRLINE, foundationPaints, type DressPaints } from './paints';

export type PanelKind = 'card';
export type StatusKind = 'pip';
export type GroundKind = 'plain';
export type LabelCase = 'as-written' | 'capitals';

/** A face by its role in the style (its sans or its mono) and a weight. */
export type DressFace = { readonly role: 'sans' | 'mono'; readonly weight: FontWeight };

export type ButtonDress = {
  readonly radius: number;
  /** The least a button is tall; a button size taller than this keeps its own (Studio's 40). */
  readonly minHeight: number;
  /** The least inside a panel. */
  readonly panelMinHeight: number;
  readonly labelFace: DressFace;
  /** The label's points; null: the button size's own Body level. */
  readonly labelSize: number | null;
  readonly labelCase: LabelCase;
  readonly trackingEm: number;
};

/** The small label: section heads, meta lines, a status's word, a chip. */
export type LabelDress = {
  readonly face: DressFace;
  readonly size: number;
  readonly case: LabelCase;
  readonly trackingEm: number;
};

/** The filter pill; its label is the button's face, case and tracking. */
export type PillDress = {
  readonly radius: number;
  readonly minHeight: number;
  readonly paddingX: SpaceName;
  readonly restWeight: FontWeight;
  readonly selectedWeight: FontWeight;
};

/** A list's row and the rule between two. */
export type RowDress = {
  readonly minHeight: number;
  /** The rule's thickness, in the border token. */
  readonly separatorWidth: number;
};

/** A panel's header row: the eyebrow. */
export type PanelHeaderFace = 'eyebrow';

export type Dress = {
  readonly layout: Layout;
  readonly panel: PanelKind;
  readonly panelHeader: PanelHeaderFace;
  readonly status: StatusKind;
  readonly button: ButtonDress;
  readonly label: LabelDress;
  readonly pill: PillDress;
  readonly row: RowDress;
  readonly radii: StyleRadii;
  readonly sheetRadius: number;
  readonly grabberRadius: number;
  readonly ground: GroundKind;
  /** Buttons', icon buttons' and fields' edge: the style's edgeWidth. */
  readonly edgeWidth: number;
  readonly paints: DressPaints;
};

/** The foundation's rows (ListRow's 44 pt touch) and rules (Divider's 1 pt). */
const ROW: RowDress = Object.freeze({ minHeight: MIN_TOUCH, separatorWidth: HAIRLINE });

/** The design's headline (Inter 600): row names and buttons. */
const BUTTON_WEIGHT: FontWeight = 600;
/** The design's label: JetBrains Mono 600 13 in capitals. */
const LABEL = Object.freeze({
  face: { role: 'mono', weight: 600 },
  size: 13,
  case: 'capitals',
  trackingEm: 0,
} as const);

/** What the shared primitives wear. */
export function dressOf(style: ResolvedStyle): Dress {
  const { radii, controls, edgeWidth } = style;
  return Object.freeze({
    layout: style.layout,
    panel: 'card',
    panelHeader: 'eyebrow',
    status: 'pip',
    button: {
      labelFace: { role: 'sans', weight: BUTTON_WEIGHT },
      labelSize: null,
      labelCase: 'as-written',
      trackingEm: 0,
      minHeight: controls.buttonMinHeight,
      panelMinHeight: controls.panelButtonMinHeight,
      radius: radii.control,
    },
    label: LABEL,
    pill: {
      paddingX: 'space4',
      restWeight: BUTTON_WEIGHT,
      selectedWeight: BUTTON_WEIGHT,
      minHeight: controls.pillMinHeight,
      radius: radii.pill,
    },
    row: ROW,
    radii,
    sheetRadius: radii.sheet,
    grabberRadius: GRABBER.radius,
    ground: 'plain',
    edgeWidth,
    paints: foundationPaints(style.tokens.colours),
  } satisfies Dress);
}
