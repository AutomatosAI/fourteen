// targets/widget/Generated.swift is the app's own colours, words and names for the iPhone's
// widget (scripts/widget-theme/swift.ts): it fails here when it is stale. Run
// `npx tsx scripts/generate-widget-theme.ts` to write it again.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  GENERATED_SWIFT_PATH,
  swiftColour,
  swiftString,
  widgetThemeSwift,
} from '../widget-theme/swift';

const ROOT = path.resolve(__dirname, '..', '..');

describe('Generated.swift', () => {
  it('is what the app’s sources write today', () => {
    expect(readFileSync(path.join(ROOT, GENERATED_SWIFT_PATH), 'utf8')).toBe(widgetThemeSwift());
  });

  it('has a colour for every look, light and dark, and falls back to the default look', () => {
    const swift = widgetThemeSwift();
    for (const look of ['night-match', 'racing-green', 'late-licence', 'classic']) {
      for (const dark of [false, true]) expect(swift).toContain(`case ("${look}", ${dark}):`);
    }
    expect(swift).toContain('return of(look: Generated.defaultLook, dark: dark)');
  });

  it('writes colours and strings Swift can read', () => {
    expect(swiftColour('#FF8000')).toBe(
      'Color(.sRGB, red: 1.0000, green: 0.5020, blue: 0.0000, opacity: 1)',
    );
    expect(() => swiftColour('#FF800080')).toThrow('not a solid');
    expect(swiftString('a "b" \\ c')).toBe('"a \\"b\\" \\\\ c"');
  });
});
