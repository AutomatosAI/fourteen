// Fourteen's colours exactly as the design writes them: the design handoff's token file
// (fourteen-tokens.json, "Fourteen" 2.0.0), its `color.light` and `color.dark` blocks, under the
// file's own names. Every value is copied, never retuned: a change starts in the design. The one
// form changed is the scrim's, which the file writes as rgba(): here it is the same colour as
// #RRGGBBAA, the form the token shape holds (types.ts Colours). fourteen.ts maps these names onto
// the shared roles and fourteen-roles.ts keeps the app's own; nothing else reads this file.

/** The file's colour names, shared by both schemes. */
export type FourteenSourceName =
  | 'background'
  | 'foreground'
  | 'card'
  | 'card-foreground'
  | 'popover'
  | 'popover-foreground'
  | 'primary'
  | 'primary-foreground'
  | 'secondary'
  | 'secondary-foreground'
  | 'muted'
  | 'muted-foreground'
  | 'accent'
  | 'accent-foreground'
  | 'destructive'
  | 'destructive-foreground'
  | 'success'
  | 'success-foreground'
  | 'warning'
  | 'warning-foreground'
  | 'info'
  | 'info-foreground'
  | 'agent'
  | 'agent-foreground'
  | 'border'
  | 'input'
  | 'ring'
  | 'chart-1'
  | 'chart-2'
  | 'chart-3'
  | 'chart-4'
  | 'chart-5'
  | 'accent-subtle'
  | 'info-subtle'
  | 'warning-subtle'
  | 'scrim'
  | 'dot-lit'
  | 'dot-unlit'
  | 'dot-ink'
  | 'avatar-1'
  | 'avatar-2'
  | 'avatar-3'
  | 'avatar-4'
  | 'avatar-5'
  | 'avatar-6'
  | 'avatar-foreground';

export type FourteenSource = Readonly<Record<FourteenSourceName, string>>;

export const FOURTEEN_LIGHT_SOURCE: FourteenSource = Object.freeze({
  background: '#F2F2F0',
  foreground: '#0B0B0C',
  card: '#FFFFFF',
  'card-foreground': '#0B0B0C',
  popover: '#FFFFFF',
  'popover-foreground': '#0B0B0C',
  primary: '#0B0B0C',
  'primary-foreground': '#FFFFFF',
  secondary: '#E9E9E6',
  'secondary-foreground': '#0B0B0C',
  muted: '#EDEDEA',
  'muted-foreground': '#5C5C61',
  accent: '#E8500F',
  'accent-foreground': '#0B0B0C',
  destructive: '#A3201A',
  'destructive-foreground': '#FFFFFF',
  success: '#B8400C',
  'success-foreground': '#FFFFFF',
  warning: '#7A6200',
  'warning-foreground': '#FFFFFF',
  info: '#45454B',
  'info-foreground': '#FFFFFF',
  agent: '#EDEDEA',
  'agent-foreground': '#0B0B0C',
  border: '#E3E3E0',
  input: '#8A8A90',
  ring: '#E8500F',
  'chart-1': '#E8500F',
  'chart-2': '#45454B',
  'chart-3': '#8E8E94',
  'chart-4': '#F0A07A',
  'chart-5': '#0B0B0C',
  'accent-subtle': '#FFF0E8',
  'info-subtle': '#EDEDEA',
  'warning-subtle': '#FBF3D2',
  // rgba(11,11,12,0.5)
  scrim: '#0B0B0C80',
  'dot-lit': '#E8500F',
  'dot-unlit': '#E3E3E0',
  'dot-ink': '#0B0B0C',
  'avatar-1': '#E6E6E3',
  'avatar-2': '#D3D3CF',
  'avatar-3': '#FFD8C4',
  'avatar-4': '#F1EEE6',
  'avatar-5': '#C6C6C1',
  'avatar-6': '#F4E3B8',
  'avatar-foreground': '#0B0B0C',
});

export const FOURTEEN_DARK_SOURCE: FourteenSource = Object.freeze({
  background: '#0A0A0B',
  foreground: '#F5F5F3',
  card: '#17171A',
  'card-foreground': '#F5F5F3',
  popover: '#1F1F23',
  'popover-foreground': '#F5F5F3',
  primary: '#F5F5F3',
  'primary-foreground': '#0A0A0B',
  secondary: '#26262B',
  'secondary-foreground': '#F5F5F3',
  muted: '#232327',
  'muted-foreground': '#A3A3A9',
  accent: '#FF5F1F',
  'accent-foreground': '#0A0A0B',
  destructive: '#FF7B70',
  'destructive-foreground': '#0A0A0B',
  success: '#FF8A55',
  'success-foreground': '#0A0A0B',
  warning: '#F2D24A',
  'warning-foreground': '#0A0A0B',
  info: '#C4C4CA',
  'info-foreground': '#0A0A0B',
  agent: '#232327',
  'agent-foreground': '#F5F5F3',
  border: '#2B2B30',
  input: '#707078',
  ring: '#FF5F1F',
  'chart-1': '#FF5F1F',
  'chart-2': '#C4C4CA',
  'chart-3': '#7C7C83',
  'chart-4': '#A9512C',
  'chart-5': '#F5F5F3',
  'accent-subtle': '#2E1A10',
  'info-subtle': '#232327',
  'warning-subtle': '#2A2610',
  // rgba(0,0,0,0.65)
  scrim: '#000000A6',
  'dot-lit': '#FF5F1F',
  'dot-unlit': '#2B2B30',
  'dot-ink': '#F5F5F3',
  'avatar-1': '#2C2C31',
  'avatar-2': '#3A3A40',
  'avatar-3': '#5A2A14',
  'avatar-4': '#25252A',
  'avatar-5': '#46464C',
  'avatar-6': '#3D3418',
  'avatar-foreground': '#F5F5F3',
});

/**
 * The file's shadows (xs to xl) per scheme, as its CSS writes them, layer by layer: offset y, blur
 * and the colour as #RRGGBBAA (the file's rgba). Dark draws no xs or sm ("none").
 */
export type SourceShadow = readonly (readonly [offsetY: number, blur: number, colour: string])[];
export type ShadowStep = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

type ShadowTable = Readonly<Record<ShadowStep, SourceShadow>>;

/** Each step's layers as written; `satisfies` keeps the tuples as tuples. */
const LIGHT_SHADOWS = {
  // 0 1px 1px rgba(11,11,12,0.04)
  xs: [[1, 1, '#0B0B0C0A']],
  // 0 1px 2px rgba(11,11,12,0.04), 0 8px 24px rgba(11,11,12,0.05)
  sm: [
    [1, 2, '#0B0B0C0A'],
    [8, 24, '#0B0B0C0D'],
  ],
  // 0 4px 12px rgba(11,11,12,0.08)
  md: [[4, 12, '#0B0B0C14']],
  // 0 12px 32px rgba(11,11,12,0.16)
  lg: [[12, 32, '#0B0B0C29']],
  // 0 -12px 40px rgba(11,11,12,0.22)
  xl: [[-12, 40, '#0B0B0C38']],
} as const satisfies ShadowTable;

const DARK_SHADOWS = {
  xs: [],
  sm: [],
  // 0 4px 12px rgba(0,0,0,0.5)
  md: [[4, 12, '#00000080']],
  // 0 12px 32px rgba(0,0,0,0.6)
  lg: [[12, 32, '#00000099']],
  // 0 -12px 40px rgba(0,0,0,0.6)
  xl: [[-12, 40, '#00000099']],
} as const satisfies ShadowTable;

export const FOURTEEN_SHADOW_SOURCE: Readonly<Record<'light' | 'dark', ShadowTable>> =
  Object.freeze({ light: Object.freeze(LIGHT_SHADOWS), dark: Object.freeze(DARK_SHADOWS) });
