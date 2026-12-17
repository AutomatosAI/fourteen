// What is ticked on the shopping list never leaves the phone (PRD-004 US-404): the files that hold
// the ticks and the list reach no API, cache or network; nothing that calls the server knows of
// them; no log line carries them; and what is shared as text is the list alone. And the screens'
// promises that a test can read from their source (there is no React renderer here).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { loggedWith, reachingFiles } from '../../lib/__tests__/phone-only';

const source = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');
/** A file without its comment lines, which may name the ticks to say they are not sent. */
const codeOf = (text: string) => text.replace(/^\s*(\/\/|\/?\*).*$/gm, '');

describe('the ticks stay on the phone', () => {
  it('are held by files that reach no API, query cache or network', () => {
    const reaching = reachingFiles('dinners');
    expect(reaching).toContain('dinners/api.ts');
    for (const file of ['ticks', 'shopping', 'share-list', 'drafts']) {
      expect(reaching).not.toContain(`dinners/${file}.ts`);
    }
  });

  it('are unknown to every file that calls the server', () => {
    for (const file of ['api.ts', 'use-dinners.ts', 'ask.ts', 'schemas.ts', 'planner.ts']) {
      expect(codeOf(source(file)), file).not.toMatch(/\btick(s|ed)?\b/);
    }
  });

  it('are in no log line', () => {
    expect(loggedWith(/\bticks?\b|ticked/i)).toEqual([]);
  });

  it('do not go with the list when it is shared', () => {
    expect(source('ShoppingList.tsx')).toContain('shareList(list)');
    expect(source('share-list.ts')).not.toContain('ticks');
  });
});

describe('the screens', () => {
  it('draw nothing of the dinners against a server without them', () => {
    expect(source('DinnersCard.tsx')).toMatch(/return offered \? .* : null;/);
    expect(source('DinnersEntry.tsx')).toMatch(/return offered \? .* : null;/);
    expect(source('DinnersScreen.tsx')).toContain('if (!offered) return <Redirect');
  });

  it('say a tick by its role and a line through the words, never by colour alone', () => {
    const list = source('ShoppingList.tsx');
    expect(list).toContain('accessibilityRole="checkbox"');
    expect(list).toContain('accessibilityState={{ checked: ticked }}');
    expect(list).toContain('line-through');
  });

  it('carry the AI caption on the draft, the dinners kept and one night', () => {
    for (const file of ['DraftView.tsx', 'KeptView.tsx', 'DinnerScreen.tsx']) {
      expect(source(file), file).toContain('BOOK_COPY.writtenByAi(COACH_NAME.chef)');
    }
  });

  it('ask for the new wording with its own version', () => {
    expect(source('WordingSheet.tsx')).toContain('version={MORE_VERSION}');
  });
});
