// The watch tells Apple Health what a workout was in Swift, and the iPhone reads it back here: the same
// numbers for the same types, the same names for the two marks, read from the Swift itself.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { CHECK_IN_TYPES, type CheckInType } from '../../today/schemas';
import { APPLE_ACTIVITY, WATCH_MARKS } from '../records';

const SWIFT = readFileSync(
  path.join(__dirname, '../../../targets/watch/Core/Sources/FourteenCore/SessionPlan.swift'),
  'utf8',
);

/** `case .sport, .other: self.init(number: 3000)`, each type with its number. */
function numbers(): Readonly<Record<string, number>> {
  const lines = [...SWIFT.matchAll(/case ((?:\.\w+(?:, )?)+): self\.init\(number: (\d+)/g)];
  return Object.fromEntries(
    lines.flatMap(([, types = '', number]) =>
      types.split(', ').map((type) => [type.slice(1), Number(number)]),
    ),
  );
}

describe('a workout the watch saves', () => {
  it('is the kind of activity the iPhone reads as its type', () => {
    const swift = numbers();
    expect(Object.keys(swift).sort()).toEqual([...CHECK_IN_TYPES].sort());
    for (const type of CHECK_IN_TYPES) {
      expect(swift[type], type).toBe(APPLE_ACTIVITY[type satisfies CheckInType]);
    }
  });

  it('carries the two marks the iPhone looks for, and no other', () => {
    const marks = [...SWIFT.matchAll(/static let (\w+) = "(com\.automatos[^"]+)"/g)];
    expect(Object.fromEntries(marks.map(([, name, key]) => [name, key]))).toEqual(WATCH_MARKS);
  });
});
