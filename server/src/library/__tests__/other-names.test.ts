// The other names of the library's moves (other-names.json): what a row may be, that a list which
// cannot be read stops the server, and that no name here is on the checked list of pictures, which is
// read first (moves/routes.ts).

import { describe, expect, it } from 'vitest';

import { LISTED_MOVES, moveKeyOf } from '../../moves/list.js';
import { OTHER_NAMES, otherNamesOf } from '../other-names.js';

describe('otherNamesOf', () => {
  it('looks a name up as a move is looked up everywhere: whatever its capitals and spaces', () => {
    const names = otherNamesOf([{ name: 'Child’s pose', wger: 1002 }, { name: 'Press-ups', wger: 182 }]);
    expect(names.get(moveKeyOf('  child’s   POSE '))).toBe(1002);
    expect(names.get(moveKeyOf('press-ups'))).toBe(182);
    expect(names.get(moveKeyOf('press ups'))).toBeUndefined();
  });

  it('refuses a name given twice, however it is written, and a row that is not a name and a number', () => {
    const row = { name: 'Squats', wger: 1951 };
    const wrong: unknown[] = [
      [row, { name: 'SQUATS', wger: 615 }],
      [{ ...row, name: '' }],
      [{ ...row, name: ' Squats' }],
      [{ ...row, name: 'Squats\nagain' }],
      [{ ...row, name: 'a'.repeat(500) }],
      [{ ...row, wger: 0 }],
      [{ ...row, wger: 1.5 }],
      [{ ...row, wger: '1951' }],
      [{ ...row, wger: 2_147_483_648 }],
      [{ name: 'Squats' }],
      [{ ...row, note: 'x' }],
      { Squats: 1951 },
      null,
    ];
    for (const list of wrong) expect(() => otherNamesOf(list)).toThrow();
  });
});

describe('the list in the repository', () => {
  it('has rows, and none of them for a name the checked list of pictures gives', () => {
    expect(OTHER_NAMES.size).toBeGreaterThan(50);
    expect(LISTED_MOVES.map((move) => moveKeyOf(move.name)).filter((name) => OTHER_NAMES.has(name))).toEqual([]);
  });
});
