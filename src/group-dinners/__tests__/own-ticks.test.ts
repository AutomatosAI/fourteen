// The ticks on a person's own list are never sent (PRD-004 US-404 stands; PRD-009 US-904 shares a
// group's list only): nothing of a group's dinners reads them, and nothing of the person's own list
// reaches the group's calls.

import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { SRC, sourceFiles } from '../../lib/__tests__/phone-only';

const code = (file: string) => readFileSync(file, 'utf8').replace(/^\s*(\/\/|\/?\*).*$/gm, '');
const group = sourceFiles(`${SRC}/group-dinners`);
const own = sourceFiles(`${SRC}/dinners`);

describe('the person’s own ticks', () => {
  it('are read by nothing of a group’s dinners', () => {
    expect(group.length).toBeGreaterThan(5);
    for (const file of group) {
      expect(code(file), file).not.toMatch(
        /dinners\/ticks|dinners\/use-planner|\buseTicks\b|TICKS_STORAGE_KEY|fourteen\.dinners\.ticks/,
      );
    }
  });

  it('reach no call of a group’s dinners', () => {
    for (const file of own) {
      expect(code(file), file).not.toMatch(/\btickOnList\b|group-dinners\/(api|outbox|use-ticks)/);
    }
  });
});
