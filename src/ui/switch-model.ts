// The Switch's logic, pure: its state in a word beside it (§4.6: never only a colour), what a press
// does, what VoiceOver and TalkBack hear, its touch, and its paint on the tokens. The drawn track
// and thumb (Switch.tsx, switch-motion.ts) are only drawn: the control round them takes the press and is the one element a screen reader
// meets. In a settings row that control is the whole row, at least the 44 pt touch target tall; on
// its own it is the switch and its word, grown to 44 by the slop every small control takes. Its
// paint is a small key in a well (PRD-008, switchFace): on, the well is filled with the main key's
// colour; off, its edge line reads at 3 to 1 on a card. The row's title, detail and note are Title 6
// and Body 6, as Settings → Notifications drew them.

import type { DepthLayer } from '../styles/tokens';
import { blendOver } from '../styles/tokens/colour-read';
import { firstMarkColour } from './accent';
import { MIN_TOUCH, hitSlopFor, type HitSlop } from './paint';
import { UI_COPY } from './strings';
import type { KeyTokens, TextLevel } from './variants';

/** The row a switch sits in takes no slop: the whole row is the touch target, at least 44 tall. */
export const SWITCH_ROW_MIN_HEIGHT = MIN_TOUCH;
/** The row's title (Title 6), and its detail, note and the switch's word (Body 6). */
export const SWITCH_TITLE_LEVEL: TextLevel = 6;
export const SWITCH_DETAIL_LEVEL: TextLevel = 6;

/** The native switch's size as iOS draws it (UISwitch), in points. */
export const NATIVE_SWITCH_SIZE = Object.freeze({ width: 51, height: 31 });

/** A switch on its own (no row): the slop that grows it to the 44 pt touch target. */
export const SWITCH_SLOP: HitSlop = Object.freeze(
  hitSlopFor(NATIVE_SWITCH_SIZE.height, NATIVE_SWITCH_SIZE.width),
);

/** 'On' or 'Off', beside the switch. */
export function switchWord(on: boolean): string {
  return on ? UI_COPY.switchOn : UI_COPY.switchOff;
}

/** What a press does: the value the switch turns to, or null where it cannot change (disabled). */
export function switchPress(value: boolean, disabled: boolean): boolean | null {
  return disabled ? null : !value;
}

/** A press on the switch or its row: `onChange` hears the new value; a disabled one does nothing. */
export function pressSwitch(
  value: boolean,
  disabled: boolean,
  onChange: (next: boolean) => void,
): void {
  const next = switchPress(value, disabled);
  if (next !== null) onChange(next);
}

export type SwitchAccessibilityState = { readonly checked: boolean; readonly disabled: boolean };

/** What VoiceOver and TalkBack hear the switch as: checked or not, and whether it can change. */
export function switchAccessibilityState(
  value: boolean,
  disabled: boolean,
): SwitchAccessibilityState {
  return { checked: value, disabled };
}

/** The muted lines under a switch row's title: its detail, then its note; blank ones dropped. */
export function switchRowLines(
  detail: string | undefined,
  note: string | null | undefined,
): readonly string[] {
  return [detail, note]
    .map((line) => (typeof line === 'string' ? line.trim() : ''))
    .filter((line) => line !== '');
}

/** A line that already ends in punctuation (a stop, a colon, a comma, a closing quote or bracket). */
const ENDS_PUNCTUATED = /[.!?…:;,)\]}"'”’»]$/;

/**
 * What a screen reader says after a switch row's name: its detail and its note, each ending in a
 * stop unless it already ends in punctuation, so the note (who may change it, why it cannot change
 * yet) is heard though the row is one element. Nothing when both are blank.
 */
export function switchRowHint(
  detail: string | undefined,
  note: string | null | undefined,
): string | undefined {
  const lines = switchRowLines(detail, note);
  if (lines.length === 0) return undefined;
  return lines.map((line) => (ENDS_PUNCTUATED.test(line) ? line : `${line}.`)).join(' ');
}

/** A switch drawn: its track on and off, and its thumb at rest and held down (PRD-008). */
export type SwitchFace = Readonly<{
  /** On: the main key's fill. Off: a well, its edge line telling it from the card. */
  on: string;
  off: string;
  edge: string;
  wellShadow: readonly DepthLayer[];
  thumb: string;
  thumbHeld: string;
  thumbShadow: readonly DepthLayer[];
  thumbHeldShadow: readonly DepthLayer[];
}>;

/** The switch in the look on screen: a small key in a well, the well filled when it is on. */
export function switchFace({ colours, relief, depth }: KeyTokens): SwitchFace {
  return {
    on: colours.primary,
    off: relief.well,
    edge: relief.edge,
    wellShadow: depth.well,
    thumb: relief.key,
    thumbHeld: relief.keyHeld,
    thumbShadow: depth.knob,
    thumbHeldShadow: depth.keyHeld,
  };
}

/** A colour as it shows on the page, so two ways of writing one colour count as one. */
const drawn = (colour: string, page: string) => blendOver(colour, page) ?? colour;

export type SwitchPaint = {
  readonly trackColor: { readonly false: string; readonly true: string };
  readonly thumbColor: string;
  /** The off track as React Native's own switch takes it on iOS; kept with the template's paint
   * (the app draws its own track now, from trackColor). */
  readonly iosBackground: string;
};

/**
 * A style that draws the switch in its own paint (Candy's Motion): its own colours for
 * each track in order, its thumb, the grounds the switch sits on, and an ink that always reads.
 */
export type OwnSwitchColours = Readonly<{
  on: readonly string[];
  off: readonly string[];
  thumb: string;
  grounds: readonly string[];
  fallback: string;
}>;

/**
 * A style's own switch colours: each track the first of its colours that
 * reads at 3 to 1 on every ground (the first of them the page) and under the thumb, the off track
 * never the on track's colour where another reads; else the fallback.
 */
export function ownSwitchPaint(own: OwnSwitchColours): SwitchPaint {
  const under = [...own.grounds, own.thumb];
  const page = own.grounds[0] ?? own.fallback;
  const on = firstMarkColour([...own.on, own.fallback], under, own.fallback);
  const left = [...own.off, own.fallback, ...own.on].filter(
    (each) => drawn(each, page) !== drawn(on, page),
  );
  const off = firstMarkColour(left, under, own.fallback);
  return { trackColor: { false: off, true: on }, thumbColor: own.thumb, iosBackground: off };
}
