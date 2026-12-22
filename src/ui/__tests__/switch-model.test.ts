// The Switch and SwitchRow, pure and from source (vitest runs no React Native renderer): the word
// beside the switch, what a press does, what VoiceOver hears it as, its touch (the whole row; a
// bare switch grown to 44 pt by its slop), and its paint on the tokens, looked up per palette so
// every mark reads at 3 to 1 (rule 10.4; the contrast test holds the pairs in every palette).

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { LOOK_IDS, tokensFor } from '../../styles/tokens';
import { MARK_CONTRAST, markRatio } from '../accent';
import { MIN_TOUCH } from '../paint';
import { UI_COPY } from '../strings';
import {
  NATIVE_SWITCH_SIZE,
  SWITCH_DETAIL_LEVEL,
  SWITCH_ROW_MIN_HEIGHT,
  SWITCH_SLOP,
  SWITCH_TITLE_LEVEL,
  pressSwitch,
  switchAccessibilityState,
  switchFace,
  switchPress,
  switchRowHint,
  switchRowLines,
  switchWord,
} from '../switch-model';

const read = (file: string) => readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const SCHEMES = ['light', 'dark'] as const;
const PALETTES = [
  ...new Set(LOOK_IDS.flatMap((look) => SCHEMES.map((scheme) => tokensFor(look, scheme)))),
];
const nameOf = ({ look, scheme }: { look: string; scheme: string }) => `${look} ${scheme}`;
describe('the switch', () => {
  it('says its state in a word beside it: On or Off', () => {
    expect([switchWord(true), switchWord(false)]).toEqual(['On', 'Off']);
    expect([UI_COPY.switchOn, UI_COPY.switchOff]).toEqual(['On', 'Off']);
  });

  it('turns on a press, and a disabled one does not change', () => {
    expect(switchPress(false, false)).toBe(true);
    expect(switchPress(true, false)).toBe(false);
    expect(switchPress(true, true)).toBeNull();
    const onChange = vi.fn();
    pressSwitch(false, false, onChange);
    pressSwitch(true, true, onChange);
    expect(onChange.mock.calls).toEqual([[true]]);
  });

  it('is heard as checked or not, and whether it can change', () => {
    expect(switchAccessibilityState(true, false)).toEqual({ checked: true, disabled: false });
    expect(switchAccessibilityState(false, true)).toEqual({ checked: false, disabled: true });
  });

  it('on its own, reaches the 44 pt touch target through its slop', () => {
    expect(NATIVE_SWITCH_SIZE).toEqual({ width: 51, height: 31 });
    expect(SWITCH_SLOP).toEqual({ top: 7, bottom: 7, left: 0, right: 0 });
    expect(NATIVE_SWITCH_SIZE.height + SWITCH_SLOP.top + SWITCH_SLOP.bottom).toBeGreaterThanOrEqual(
      MIN_TOUCH,
    );
    expect(NATIVE_SWITCH_SIZE.width).toBeGreaterThanOrEqual(MIN_TOUCH);
  });

  it('is one control: the press round the drawn switch is named, stated and grown (read from source)', () => {
    const source = read('Switch.tsx');
    expect(source).toContain('onPress={() => pressSwitch(value, disabled, onChange)}');
    expect(source).toMatch(/disabled=\{disabled\}\s+hitSlop=\{SWITCH_SLOP\}/);
    expect(source).toContain('accessibilityRole="switch"');
    expect(source).toContain('accessibilityLabel={accessibilityLabel}');
    expect(source).toMatch(/readonly accessibilityLabel: string;/);
    expect(source).toContain('accessibilityState={switchAccessibilityState(value, disabled)}');
    // the word and the drawn track are drawn only: no touch, no second stop
    expect(source).toMatch(
      /accessibilityElementsHidden\s+importantForAccessibility="no-hide-descendants"/,
    );
    expect(source).toContain(
      "face: { flexDirection: 'row', alignItems: 'center', pointerEvents: 'none' }",
    );
    expect(source).toMatch(/<Animated\.View\s+accessible=\{false\}/);
    expect(source).toContain('<SwitchTrack {...props} />');
    expect(source).not.toContain('onValueChange');
  });
});

describe('the drawn switch (Switch.tsx, switch-motion.ts)', () => {
  const source = read('Switch.tsx');

  it("is the app's own track and thumb, painted by switchFace, no longer React Native's", () => {
    expect(source).not.toMatch(/import\s*\{[^}]*\bSwitch\b[^}]*\}\s*from 'react-native'/);
    expect(source).toContain('const paint = switchFace(tokens);');
    expect(source).toContain('const { off, on, edge } = paint;');
    expect(source).toContain('backgroundColor: held ? paint.thumbHeld : paint.thumb');
  });

  it('crosses in its own time, and under Reduce Motion is at its end at once', () => {
    expect(source).toContain('const still = useReduceMotion();');
    expect(source).toContain(
      'progress.value = withTiming(switchTarget(value), { duration: still ? 0 : KEY_MOTION.onOff });',
    );
  });

  it('starts at its value, so the first frame is already right', () => {
    expect(source).toContain('useSharedValue(switchTarget(value))');
  });

  it('lies flat with a dashed line when it cannot change, and is never faded', () => {
    expect(source).toContain("borderStyle: disabled ? 'dashed' : 'solid'");
    expect(source).not.toContain('opacity');
  });
});

describe('the switch row', () => {
  it('is at least the 44 pt touch target tall, its words at Title 6 and Body 6', () => {
    expect(SWITCH_ROW_MIN_HEIGHT).toBe(MIN_TOUCH);
    expect(SWITCH_ROW_MIN_HEIGHT).toBe(44);
    expect([SWITCH_TITLE_LEVEL, SWITCH_DETAIL_LEVEL]).toEqual([6, 6]);
    expect(read('SwitchRow.tsx')).toMatch(/minHeight: SWITCH_ROW_MIN_HEIGHT/);
  });

  it('is the control: a press anywhere turns it, named by its title, its lines as the hint', () => {
    const source = read('SwitchRow.tsx');
    expect(source).toContain('onPress={() => pressSwitch(value, disabled, onChange)}');
    expect(source).toContain('disabled={disabled}');
    expect(source).toContain('accessibilityRole="switch"');
    expect(source).toContain('accessibilityLabel={title}');
    expect(source).toContain('accessibilityHint={switchRowHint(detail, note)}');
    expect(source).toContain('accessibilityState={switchAccessibilityState(value, disabled)}');
  });

  it('draws the Switch inside out of the touch and out of the accessibility tree', () => {
    const source = read('SwitchRow.tsx');
    expect(source).toMatch(
      /style=\{styles\.drawnOnly\}\s+accessibilityElementsHidden\s+importantForAccessibility="no-hide-descendants"\s*>\s*<Switch \{\.\.\.control\} accessibilityLabel=\{title\} held=\{pressed\} \/>/,
    );
    expect(source).toContain("drawnOnly: { pointerEvents: 'none' }");
  });

  it('shows the detail, then the note, and drops an empty one', () => {
    expect(switchRowLines('Covers questions', 'Only owners change it')).toEqual([
      'Covers questions',
      'Only owners change it',
    ]);
    expect(switchRowLines(undefined, 'A note')).toEqual(['A note']);
    expect(switchRowLines('', null)).toEqual([]);
    expect(switchRowLines('   ', '\n\t')).toEqual([]);
    expect(switchRowLines(' Covers questions ', '  ')).toEqual(['Covers questions']);
  });

  it('says the detail and the note as its hint, a stop only where no punctuation ends it', () => {
    expect(switchRowHint('Covers questions', 'Only owners change it.')).toBe(
      'Covers questions. Only owners change it.',
    );
    expect(switchRowHint('Sent at 8?', null)).toBe('Sent at 8?');
    expect(switchRowHint(' A note ', undefined)).toBe('A note.');
    expect(switchRowHint('Covers:', 'Questions, approvals,')).toBe('Covers: Questions, approvals,');
    expect(switchRowHint('Beta (for now)', '“Pause”')).toBe('Beta (for now) “Pause”');
    expect(switchRowHint(undefined, null)).toBeUndefined();
    expect(switchRowHint('  ', ' ')).toBeUndefined();
  });
});

describe('the switch’s paint (PRD-008)', () => {
  it.each(PALETTES.map((tokens) => [nameOf(tokens), tokens] as const))(
    '%s: a small key in a well, the well filled with the main key’s colour when it is on',
    (_name, tokens) => {
      const { colours, depth, relief } = tokens;
      expect(switchFace(tokens)).toEqual({
        on: colours.primary,
        off: relief.well,
        edge: relief.edge,
        wellShadow: depth.well,
        thumb: relief.key,
        thumbHeld: relief.keyHeld,
        thumbShadow: depth.knob,
        thumbHeldShadow: depth.keyHeld,
      });
    },
  );

  it.each(PALETTES.map((tokens) => [nameOf(tokens), tokens] as const))(
    '%s: on and off are never one colour, and each reads on the page and on a card',
    (_name, tokens) => {
      const { colours } = tokens;
      const { on, off, edge, thumb } = switchFace(tokens);
      expect(on).not.toBe(off);
      for (const ground of [colours.background, colours.card]) {
        // on by its fill, off by the line round its well
        for (const mark of [on, edge]) {
          expect(markRatio(mark, ground, colours.background)).toBeGreaterThanOrEqual(MARK_CONTRAST);
        }
      }
      expect(markRatio(thumb, on, colours.background)).toBeGreaterThanOrEqual(MARK_CONTRAST);
    },
  );
});
