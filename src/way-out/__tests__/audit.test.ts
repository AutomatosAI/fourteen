// The way-out card as the code draws it (PRD-003 US-306), read from the product tree with comments
// removed: nothing about the card is sent or logged (no file of it reaches the API client, the
// logger or a report), it carries no AI caption, it is drawn in one place only, in Auto's private
// thread, and its words are fixed and name no app but the one the server's settings give.

import { describe, expect, it } from 'vitest';

import { codeOf } from '../../release/__tests__/support/code';
import { productFiles } from '../../release/__tests__/support/tree';
import { WAY_OUT_COPY } from '../strings';

/** The whole product tree is read: longer than the default limit on a busy machine. */
const WHOLE_TREE_MS = 30_000;
const CARD_FILES = productFiles().filter((file) => file.startsWith('src/way-out/'));

describe('the way-out card’s code', () => {
  it('is read from the product tree', () => {
    expect(CARD_FILES).toEqual(
      expect.arrayContaining(['src/way-out/WayOutCard.tsx', 'src/way-out/use-way-out.ts']),
    );
  });

  it.each(CARD_FILES)('%s sends nothing and logs nothing', (file) => {
    const code = codeOf(file);
    expect(code).not.toMatch(/\blogger\b|console\.|\/api\/|useApiClient|\.request\(|fetch\(/);
  });

  it.each(CARD_FILES)('%s draws no AI caption', (file) => {
    expect(codeOf(file)).not.toMatch(/writtenByAi|POWERED_BY|Written by AI/);
  });

  it(
    'is drawn in Auto’s private thread only',
    () => {
      const drawers = productFiles().filter((file) => codeOf(file).includes('<WayOutCard'));
      expect(drawers).toEqual(['src/coaches/ThreadScreen.tsx']);
      expect(codeOf('src/coaches/ThreadScreen.tsx')).toMatch(
        /coach === 'auto' \? \(?\s*<WayOutCard/,
      );
    },
    WHOLE_TREE_MS,
  );

  it('opens Step back’s own sheet there, the one Settings has, and is told to a screen reader', () => {
    const code = codeOf('src/way-out/WayOutCard.tsx');
    expect(code).toContain('<StepBackSheet visible={sheet} onClose={() => close(false)}/>');
    expect(code).toContain('offered ? setSheet(true) : open(routes.sharing)');
    expect(codeOf('src/sharing/StepBackRow.tsx')).toContain('<StepBackSheet visible={open}');
    expect(code.match(/useAnnounce\(/g)).toHaveLength(2);
    expect(code.match(/accessibilityLiveRegion="polite"/g)).toHaveLength(3);
  });

  it('names the other app only by the name it is given', () => {
    expect(WAY_OUT_COPY.offer('{name}')).toContain('{name} is a quieter app from the same people');
    expect(WAY_OUT_COPY.offer('X')).not.toContain('{name}');
  });
});
