// How the frame is wired, read from the source (vitest runs no React Native renderer): the room
// decides and never the device, the tab bar is one component with two shapes, a sheet turns with
// its window, and nothing about a phone's width is drawn differently.

import { describe, expect, it } from 'vitest';

import { codeOf } from '../../release/__tests__/support/code';
import { productFiles, readRepoFile } from '../../release/__tests__/support/tree';

describe('the room decides, never the device (T1)', () => {
  it('has no product file that asks whether this is an iPad or lies on its side', () => {
    const asks = /\bisPad\b|\bisTablet\b|userInterfaceIdiom|DeviceType\.TABLET|isLandscape/;
    // the text first: parsing every file for its code takes seconds on a busy machine
    const named = productFiles().filter((file) => asks.test(readRepoFile(file)));
    // one file asks, for the word a sentence says (T8), never for a layout
    expect(named.filter((file) => asks.test(codeOf(file)))).toEqual(['src/layout/device.ios.ts']);
  });
});

describe('the places are one list in two shapes (T3)', () => {
  const bar = codeOf('src/ui/TabBar.tsx');
  const rail = codeOf('src/layout/TabRail.tsx');
  const tabs = codeOf('src/shell/AppTabs.tsx');

  it('hands the rail the bar’s own items and press', () => {
    expect(bar).toMatch(/<TabRail items=\{items\} chrome=\{chrome\} onPress=\{press\}/);
    expect(bar).toContain("useWidthClass() !== 'compact'");
  });

  it('names every place on the rail, selected or not, to VoiceOver too', () => {
    expect(rail).toContain('accessibilityRole="tab"');
    expect(rail).toContain('accessibilityLabel={item.label}');
    expect(rail).toContain('accessibilityState={{ selected: item.selected }}');
    expect(rail).toMatch(/\{item\.label\}\s*<\/Text>/);
    expect(rail).not.toMatch(/named|showLabel/);
  });

  it('only moves the bar: the navigator and its screens are the same at every width', () => {
    expect(tabs.match(/<Tabs\b(?!\.)/g)).toHaveLength(1);
    expect(tabs).toMatch(/tabBarPosition: 'left'/);
    expect(tabs).toContain('<RailContext.Provider value={rail}>');
  });
});

describe('a sheet (T2, T6, T7)', () => {
  const sheet = codeOf('src/ui/Sheet.tsx');

  it('turns with the window: a Modal is portrait only unless told', () => {
    expect(sheet).toContain('supportedOrientations={[...ORIENTATIONS]}');
    for (const way of ['portrait', 'portrait-upside-down', 'landscape-left', 'landscape-right']) {
      expect(sheet).toContain(`'${way}'`);
    }
  });

  it('closes on the system’s request and on escape', () => {
    expect(sheet).toContain('onRequestClose={onClose}');
    expect(sheet).toContain('onAccessibilityEscape={onClose}');
  });

  it('wears a card’s style only where there is one, in one tree', () => {
    expect(sheet.match(/<Modal\b/g)).toHaveLength(1);
    expect(sheet).toContain('card?.sheet');
    expect(sheet).toContain('card?.dock');
  });
});

describe('what a pointer can press (T7)', () => {
  it('shows it on the tab bar in both shapes', () => {
    expect(codeOf('src/ui/TabBar.tsx')).toContain('...POINTER');
    expect(codeOf('src/layout/TabRail.tsx')).toContain('...POINTER');
  });
});

describe('beside the rail (T3)', () => {
  it('gives the insets to the rail, the screen and the foot, each once', () => {
    expect(codeOf('src/ui/Screen.tsx')).toContain('screenEdges(edges, useRailRoom() > 0)');
    expect(codeOf('src/ui/Foot.tsx')).toContain('useFootDrop()');
    expect(codeOf('src/layout/use-layout.ts')).toContain('railRoom({');
  });
});

describe('a pane out of sight (T2)', () => {
  const frame = codeOf('src/layout/TwoColumns.tsx');

  it('keeps its size, so its scroll stays where it was', () => {
    expect(frame).not.toContain("display: 'none'");
    expect(frame).toContain('absoluteFillObject, opacity: 0');
  });

  it('takes no touch and is not read out', () => {
    expect(frame).toContain("pointerEvents={state.hidden ? 'none' : 'auto'}");
    expect(frame).toContain('accessibilityElementsHidden={state.hidden}');
  });
});
