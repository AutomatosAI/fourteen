// The shape every palette's tokens take (D-TOKENS, PRD-001 §4.6), the template's unchanged but for
// its style ids. A screen reads a Tokens value through useTokens() and never a colour. The colour
// names are Studio's (studio-source.ts), so Fourteen's palette (fourteen.ts) fills the same shape;
// Fourteen's own roles sit beside it in fourteen-roles.ts (docs/app-standard.md rule 1.2).

import type { TypeScale } from '../type';
import type { Relief } from './depth-source';
import type { STUDIO_LIGHT_SOURCE } from './studio-source';

export type ColourScheme = 'light' | 'dark';

/** The app's one style. The template's five style ids went with the other styles (TEMPLATE.md). */
export type StyleId = 'fourteen';

/**
 * The colours a person picks in Settings > Appearance, each light and dark (looks.ts). The style
 * (type, radii, controls) is the same for all four; only the colours change.
 */
export type LookId = 'night-match' | 'racing-green' | 'late-licence' | 'classic';

/** 'muted-foreground' → 'mutedForeground', 'chart-1' → 'chart1'. */
type Camel<S extends string> = S extends `${infer Head}-${infer Tail}`
  ? `${Head}${Capitalize<Camel<Tail>>}`
  : S;

/** A '--' source key as the property a layout reads: '--cc-hover-border' → 'ccHoverBorder'. */
export type TokenName<Key> = Key extends `--${infer Name}` ? Camel<Name> : never;

export type ColourName = TokenName<keyof typeof STUDIO_LIGHT_SOURCE>;

/** Every colour as #RRGGBB, or #RRGGBBAA where the source carries an alpha (accent2). */
export type Colours = Readonly<Record<ColourName, string>>;

export type RadiusName =
  'tag' | 'chip' | 'segment' | 'control' | 'card' | 'panel' | 'pill' | 'sheet' | 'full';
export type Radii = Readonly<Record<RadiusName, number>>;

export type SpaceName = `space${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10}`;
export type Spacing = Readonly<Record<SpaceName, number>>;

/** One layer of React Native's boxShadow (new architecture), structurally its BoxShadowValue. */
export type ShadowLayer = {
  readonly offsetX: number;
  readonly offsetY: number;
  readonly blurRadius: number;
  readonly color: string;
};

export type ShadowName = 'hairline' | 'card' | 'active' | 'toast' | 'dialog';
export type Shadows = Readonly<Record<ShadowName, readonly ShadowLayer[]>>;

/** One layer of a surface's depth (depth.ts): a boxShadow layer with its spread, inset or not. */
export type DepthLayer = ShadowLayer & {
  readonly spreadDistance: number;
  readonly inset: boolean;
};

/** A surface's depth by meaning (depth.ts). */
export type DepthName = 'raised' | 'raisedPressed' | 'key' | 'keyHeld' | 'well' | 'docked' | 'knob';
export type Depth = Readonly<Record<DepthName, readonly DepthLayer[]>>;

/** The chat thread's two boxes and Auto's avatar (D72), resolved opaque as #RRGGBB. */
export type ThreadPaint = {
  /** Auto's box: a Studio card. */
  readonly autoFill: string;
  /** Auto's box's 1 pt edge: the card's border. */
  readonly autoBorder: string;
  /** The user's box: primary at 10 % over the page (the web's bg-primary/10). */
  readonly userFill: string;
  /** The user's box's 1 pt edge: primary at 10 % over its fill (the web's border-primary/10). */
  readonly userBorder: string;
  /** The disc behind Auto's sail. */
  readonly avatar: string;
  /** The sail on the disc: the web's white mark. */
  readonly sail: string;
};

export type Tokens = {
  readonly style: StyleId;
  readonly look: LookId;
  readonly scheme: ColourScheme;
  readonly colours: Colours;
  readonly radii: Radii;
  readonly spacing: Spacing;
  readonly shadows: Shadows;
  /** How far a surface stands off the page, by meaning (depth.ts). */
  readonly depth: Depth;
  /** The fills and lines those surfaces and the lit drawings wear (depth-source.ts). */
  readonly relief: Relief;
  readonly type: TypeScale;
  readonly thread: ThreadPaint;
};
