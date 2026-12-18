// The Switch and SwitchRow, pure and from source (vitest runs no React Native renderer): the word
// beside the switch, what a press does, what VoiceOver hears it as, its touch (the whole row; a
// bare switch grown to 44 pt by its slop), and its paint on the tokens, looked up per palette so
// every mark reads at 3 to 1 (rule 10.4; the contrast test holds the pairs in every palette).

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { contrastRatio } from '../../core/web/lib/look-kit/contrast';
import { LOOK_IDS, tokensFor, type Colours } from '../../styles/tokens';
import { FOURTEEN_COLOURS } from '../../styles/tokens/fourteen';
import { rgba } from '../../core/web/lib/look-kit/css';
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
  switchPaint,
  switchPress,
  switchRowHint,
  switchRowLines,
  switchTokens,
  switchWord,
} from '../switch-model';

const read = (file: string) => readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const SCHEMES = ['light', 'dark'] as const;
const PALETTES = [
  ...new Set(LOOK_IDS.flatMap((look) => SCHEMES.map((scheme) => tokensFor(look, scheme)))),
];
const nameOf = ({ style, scheme }: { style: string; scheme: string }) => `${style} ${scheme}`;
/** A track reads as drawn on the page and on a card (accent.ts markRatio). */
const readsAsTrack = (colours: Colours, track: keyof Colours) =>
  ['background', 'card'].every(
    (ground) =>
      markRatio(colours[track], colours[ground as keyof Colours], colours.background) >=
      MARK_CONTRAST,
  );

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
    expect(source).toContain('<SwitchTrack value={value} disabled={disabled} />');
    expect(source).not.toContain('onValueChange');
  });
});

describe('the drawn switch (Switch.tsx, switch-motion.ts)', () => {
  const source = read('Switch.tsx');

  it("is the app's own track and thumb, painted by switchPaint, no longer React Native's", () => {
    expect(source).not.toMatch(/import\s*\{[^}]*\bSwitch\b[^}]*\}\s*from 'react-native'/);
    expect(source).toContain('const paint = switchPaint(colours);');
    expect(source).toContain('const off = paint.trackColor.false;');
    expect(source).toContain('const on = paint.trackColor.true;');
    expect(source).toContain('backgroundColor: paint.thumbColor');
  });

  it('springs the thumb, and under Reduce Motion sets it at its end with no spring', () => {
    expect(source).toContain('const still = useReduceMotion();');
    expect(source).toContain(
      'progress.value = still ? target : withSpring(target, SWITCH_SPRING);',
    );
  });

  it('starts at its value, so the first frame is already right', () => {
    expect(source).toContain('useSharedValue(switchTarget(value))');
  });

  it('is drawn faded when disabled, as the system switch is', () => {
    expect(source).toContain('opacity: disabled ? DISABLED_OPACITY : 1');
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
      /style=\{styles\.drawnOnly\}\s+accessibilityElementsHidden\s+importantForAccessibility="no-hide-descendants"\s*>\s*<Switch \{\.\.\.control\} accessibilityLabel=\{title\} \/>/,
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

describe('the switch’s paint (rule 10.4)', () => {
  it.each(PALETTES.map((tokens) => [nameOf(tokens), tokens.colours] as const))(
    '%s: the on look is the primary track and a card thumb, as before',
    (_name, colours) => {
      const { onTrack, thumb } = switchTokens(colours);
      expect([onTrack, thumb]).toEqual(['primary', 'card']);
      expect(switchPaint(colours).trackColor.true).toBe(colours.primary);
      expect(switchPaint(colours).thumbColor).toBe(colours.card);
    },
  );

  it('chooses the quietest off track that reads, per palette', () => {
    const chosen = Object.fromEntries(
      PALETTES.map((tokens) => [nameOf(tokens), switchTokens(tokens.colours).offTrack]),
    );
    // Fourteen's muted ground is too quiet to read as a track; its strong border reads at 3 to 1
    expect(chosen).toEqual({ 'fourteen light': 'border2', 'fourteen dark': 'border2' });
  });

  it.each(PALETTES.map((tokens) => [nameOf(tokens), tokens.colours] as const))(
    '%s: paints iOS’s off track and the off track in the one token',
    (_name, colours) => {
      const paint = switchPaint(colours);
      expect(paint.iosBackground).toBe(paint.trackColor.false);
      expect(paint.trackColor.false).toBe(colours[switchTokens(colours).offTrack]);
    },
  );

  it('keeps the muted track where it reads', () => {
    const light = FOURTEEN_COLOURS.light;
    const readable: Colours = { ...light, muted: light.mutedForeground };
    expect(switchTokens(readable).offTrack).toBe('muted');
  });

  it('never paints the two tracks in one colour while the palette has two that read', () => {
    const light = FOURTEEN_COLOURS.light;
    const quiet = { muted: light.background, border2: light.background, fg3: light.background };
    const lost: Colours = { ...light, ...quiet, mutedForeground: light.background };
    const { onTrack, offTrack } = switchTokens(lost);
    // Fourteen's primary is its main ink: the off track is the next colour that reads
    expect(lost.primary).toBe(lost.foreground);
    expect(onTrack).toBe('primary');
    expect(lost[offTrack]).not.toBe(lost[onTrack]);
    expect(readsAsTrack(lost, offTrack)).toBe(true);
    const neither: Colours = { ...lost, primary: light.background, foreground: light.background };
    const both = switchTokens(neither);
    expect(neither[both.onTrack]).not.toBe(neither[both.offTrack]);
    expect([readsAsTrack(neither, both.onTrack), readsAsTrack(neither, both.offTrack)]).toEqual([
      true,
      true,
    ]);
  });

  it('falls to the main ink for both only where nothing else reads', () => {
    const light = FOURTEEN_COLOURS.light;
    const bare = Object.fromEntries(
      Object.keys(light).map((name) => [name, light.background]),
    ) as unknown as Colours;
    const onlyInk: Colours = { ...bare, foreground: light.foreground };
    expect(switchTokens(onlyInk)).toEqual({
      onTrack: 'foreground',
      thumb: 'card',
      offTrack: 'foreground',
    });
  });

  it('measures each candidate as it is drawn, skips one it cannot read, and never throws', () => {
    const light = FOURTEEN_COLOURS.light;
    const odd: Colours = {
      ...light,
      muted: rgba(light.mutedForeground, 0.2),
      border2: `${light.foreground}10`,
      fg3: 'transparent',
      mutedForeground: 'nonsense',
    };
    expect(() => switchTokens(odd)).not.toThrow();
    const { offTrack } = switchTokens(odd);
    expect(['muted', 'border2', 'fg3', 'mutedForeground']).not.toContain(offTrack);
    expect(readsAsTrack(odd, offTrack)).toBe(true);
    const unreadable: Colours = { ...light, background: 'nonsense', card: 'nonsense' };
    expect(() => switchPaint(unreadable)).not.toThrow();
    expect(switchTokens(unreadable)).toMatchObject({
      onTrack: 'foreground',
      offTrack: 'foreground',
    });
  });

  it('takes the main ink on where the strong ink is lost, so the card thumb still reads on it', () => {
    const light = FOURTEEN_COLOURS.light;
    const paleOn: Colours = { ...light, primary: light.card };
    expect(switchTokens(paleOn)).toEqual({
      onTrack: 'foreground',
      thumb: 'card',
      offTrack: 'border2',
    });
  });

  it.each(PALETTES.map((tokens) => [nameOf(tokens), tokens.colours] as const))(
    '%s: the card thumb reads on both tracks',
    (_name, colours) => {
      const { onTrack, offTrack } = switchTokens(colours);
      for (const track of [onTrack, offTrack]) {
        expect(contrastRatio(colours.card, colours[track]), track).toBeGreaterThanOrEqual(
          MARK_CONTRAST,
        );
      }
    },
  );

  it('decides once for a palette object', () => {
    const palette = { ...FOURTEEN_COLOURS.light };
    expect(switchTokens(palette).offTrack).toBe('border2');
    palette.muted = palette.mutedForeground; // a palette is never changed in place: this shows the answer is kept
    expect(switchTokens(palette).offTrack).toBe('border2');
    expect(switchTokens({ ...palette }).offTrack).toBe('muted');
  });
});
