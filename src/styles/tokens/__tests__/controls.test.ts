// The style's control sizes (tokens/controls.ts): Fourteen builds its own list beside Studio's
// pinned one, with the design's 44 pt touch target as the least any button, pill or segment is tall
// and larger buttons, icon buttons and fields. The style resolves with it, the dress reads its
// heights from it, and the primitives read it through useStyle() (from source: no React Native
// renderer in node).

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { CONTROL_SPECS } from '../../controls';
import { dressOf } from '../../dress/dress';
import { ALL_STYLES } from '../../dress/__tests__/fixtures';
import { DRESS_MIN_HEIGHT, STYLE_CONTROLS } from '../controls';

const UI = path.resolve(__dirname, '..', '..', '..', 'ui');
const read = (file: string) => readFileSync(path.join(UI, file), 'utf8');
const FOURTEEN = STYLE_CONTROLS.fourteen;

describe('STYLE_CONTROLS', () => {
  it('has the one style', () => {
    expect(Object.keys(STYLE_CONTROLS)).toEqual(['fourteen']);
    expect(DRESS_MIN_HEIGHT).toBe(44);
  });

  it('is at least 44 tall for every button, pill and segment', () => {
    expect(FOURTEEN.buttonMinHeight).toBe(DRESS_MIN_HEIGHT);
    expect(FOURTEEN.panelButtonMinHeight).toBe(DRESS_MIN_HEIGHT);
    expect(FOURTEEN.pillMinHeight).toBe(DRESS_MIN_HEIGHT);
    expect(FOURTEEN.segment.minHeight).toBe(DRESS_MIN_HEIGHT);
    expect(FOURTEEN.button.sm.height).toBeGreaterThanOrEqual(DRESS_MIN_HEIGHT);
    expect(FOURTEEN.button.md.height).toBeGreaterThanOrEqual(DRESS_MIN_HEIGHT);
    expect(FOURTEEN.iconButton.md.box).toBeGreaterThanOrEqual(DRESS_MIN_HEIGHT);
  });

  it('keeps the shared specs it does not change', () => {
    expect(FOURTEEN.segment.trackInset).toBe(CONTROL_SPECS.segment.trackInset);
    expect(FOURTEEN.button.sm.paddingX).toBe('space5');
  });
});

describe('the style resolves with its list', () => {
  it.each(ALL_STYLES.map((style) => [style.tone, style] as const))(
    'fourteen %s: the list, and the dress takes its least heights from it',
    (_tone, style) => {
      expect(style.controls).toBe(FOURTEEN);
      const dress = dressOf(style);
      expect(dress.button.minHeight).toBe(style.controls.buttonMinHeight);
      expect(dress.button.panelMinHeight).toBe(style.controls.panelButtonMinHeight);
      expect(dress.pill.minHeight).toBe(style.controls.pillMinHeight);
    },
  );
});

describe('the primitives read their style’s list', () => {
  it.each([
    ['Button.tsx', /const metrics = style\.controls\.button\[size\];/],
    ['IconButton.tsx', /const \{ box, icon \} = useStyle\(\)\.controls\.iconButton\[size\];/],
    ['TextField.tsx', /const \{ field \} = style\.controls;/],
    ['SegmentedControl.tsx', /const sizes = style\.controls\.segment;/],
  ])('%s', (file, reads) => {
    const source = read(file);
    expect(source).toMatch(reads);
    expect(source).not.toMatch(
      /BUTTON_SIZES|ICON_BUTTON_SIZES|FIELD_HEIGHT|SEGMENT_(MIN_HEIGHT|TRACK_INSET|PADDING_Y|GAP)/,
    );
  });

  it('draws a field at its list’s heights, one line or many', () => {
    expect(read('TextField.tsx')).toMatch(
      /\(multiline \? field\.multilineMinHeight : field\.height\) - tone\.borderWidth \* 2/,
    );
  });
});
