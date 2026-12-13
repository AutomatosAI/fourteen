// The ground behind a screen and what follows from its tone (ground/ground.ts): Fourteen's plain
// background, the status bar's content against it and the keyboard, which follows the window. The
// template's other grounds went with their styles.

import { describe, expect, it } from 'vitest';

import { dressOf } from '../../dress/dress';
import { ALL_STYLES, FOURTEEN_DARK, FOURTEEN_LIGHT } from '../../dress/__tests__/fixtures';
import { keyboardAppearanceFor, statusBarStyle } from '../ground';

describe('the status bar', () => {
  it('draws dark content on a light ground and light on a dark one', () => {
    expect(statusBarStyle('light')).toBe('dark');
    expect(statusBarStyle('dark')).toBe('light');
    expect(statusBarStyle(FOURTEEN_LIGHT.tone)).toBe('dark');
    expect(statusBarStyle(FOURTEEN_DARK.tone)).toBe('light');
  });
});

describe('the keyboard', () => {
  it.each(ALL_STYLES.map((style) => [style.tone, style] as const))(
    'fourteen %s: follows the window, which follows the scheme',
    (_tone, style) => {
      expect(keyboardAppearanceFor(style)).toBe('default');
    },
  );
});

describe('the ground', () => {
  it('is the plain background in both schemes', () => {
    for (const style of ALL_STYLES) expect(dressOf(style).ground).toBe('plain');
  });
});
