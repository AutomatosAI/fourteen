// Every switch in the app, read from every product file (rules 10.1, 10.2 and 10.4): the Switch
// primitive and its row (the template's styles that drew their own switches went with those
// styles). Each is one control: it takes its state from switch-model.ts, its touch is at least 44
// points, and the switch itself (the app's own track and thumb; React Native's is drawn nowhere) is
// only drawn, out of the touch and out of the accessibility tree, so it is neither a second,
// smaller target nor a second stop. Were React Native's switch ever drawn again, the same holds it.
// Their colours are held in the contrast test (src/styles/__tests__/contrast.test.ts).

import { describe, expect, it } from 'vitest';

import { productFiles, readRepoFile } from '../../release/__tests__/support/tree';
import { FOURTEEN_COLOURS } from '../../styles/tokens/fourteen';
import { ownSwitchPaint } from '../switch-model';

const ROLE = 'accessibilityRole="switch"';
const NATIVE_SWITCH = /import\s*\{[^}]*\bSwitch\b[^}]*\}\s*from 'react-native'/;

const files = productFiles().filter((file) => file.endsWith('.tsx'));
const sources = files.map((file) => ({ file, source: readRepoFile(file) }));
const switches = sources.filter(({ source }) => source.includes(ROLE));
const natives = sources.filter(({ source }) => NATIVE_SWITCH.test(source));

describe('every switch is one control', () => {
  it('finds the primitive and its row', () => {
    expect(switches.map(({ file }) => file)).toEqual(
      expect.arrayContaining(['src/ui/Switch.tsx', 'src/ui/SwitchRow.tsx']),
    );
  });

  it("draws the app's own switch: no product file draws React Native's", () => {
    expect(natives.map(({ file }) => file)).toEqual([]);
  });

  it('draws its own track and thumb only: not touched, not heard, and never its own press', () => {
    const source = readRepoFile('src/ui/Switch.tsx');
    expect(source).toMatch(
      /accessibilityElementsHidden\s+importantForAccessibility="no-hide-descendants"/,
    );
    expect(source).toMatch(/pointerEvents: 'none'/);
    expect(source).toMatch(/<Animated\.View\s+accessible=\{false\}/);
    expect(source).not.toContain('onValueChange');
    expect(source.match(/<Pressable/g)).toHaveLength(1);
  });

  it('takes its state from switch-model.ts wherever a switch is heard', () => {
    const own = switches.filter(({ source }) => !source.includes('switchAccessibilityState('));
    expect(own.map(({ file }) => file)).toEqual([]);
  });

  it("draws React Native's switch only: not touched, not heard, and never its own press", () => {
    for (const { file, source } of natives) {
      expect(source, file).toMatch(
        /accessibilityElementsHidden\s+importantForAccessibility="no-hide-descendants"/,
      );
      expect(source, file).toMatch(/pointerEvents: 'none'/);
      expect(source, file).toMatch(/accessible=\{false\}/);
      expect(source, file).not.toContain('onValueChange');
    }
  });
});

describe("a style's own switch colours, by the switch's one rule", () => {
  const { card: PAGE, foreground: INK, background: PALE, fg3: MID } = FOURTEEN_COLOURS.light;

  it('keeps the first colour that reads on every ground and under the thumb', () => {
    const paint = ownSwitchPaint({
      on: [INK],
      off: [PALE, MID],
      thumb: PAGE,
      grounds: [PAGE],
      fallback: INK,
    });
    expect(paint).toEqual({
      trackColor: { false: MID, true: INK },
      thumbColor: PAGE,
      iosBackground: MID,
    });
  });

  it('never takes the on colour for the off track while another reads', () => {
    const paint = ownSwitchPaint({
      on: [INK],
      off: [INK, MID],
      thumb: PAGE,
      grounds: [PAGE],
      fallback: INK,
    });
    expect(paint.trackColor).toEqual({ false: MID, true: INK });
  });

  it('skips a colour it cannot read, and never throws', () => {
    const own = {
      on: ['nonsense', INK],
      off: ['transparent', MID],
      thumb: PAGE,
      grounds: [PAGE],
      fallback: INK,
    };
    expect(ownSwitchPaint(own).trackColor).toEqual({ false: MID, true: INK });
  });

  it('falls back to the ink that reads where none does', () => {
    const paint = ownSwitchPaint({
      on: [PALE],
      off: [PALE],
      thumb: PAGE,
      grounds: [PAGE],
      fallback: INK,
    });
    expect(paint.trackColor).toEqual({ false: INK, true: INK });
  });
});
