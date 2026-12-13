// The app judges a name as the server does. The server's own cases (server/name-cases.json, written
// beside its rule) are read here, so a change on either side that the other does not make fails
// both suites. Then the forfeit, which the cases file does not hold, and the app's own cases.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import {
  SHOWS_AS_NOTHING,
  forfeitProblem,
  forfeitToSend,
  groupNameProblem,
  nameProblem,
  tidy,
} from '../typed-names';

const CASES_FILE = path.resolve(__dirname, '../../../server/name-cases.json');

const Cases = z.object({
  valid: z.array(z.object({ typed: z.string(), kept: z.string() })).min(1),
  invalid: z.array(z.string()).min(1),
});
const CasesFile = z.object({ personNames: Cases, groupNames: Cases });

const cases = CasesFile.parse(JSON.parse(readFileSync(CASES_FILE, 'utf8')));
const shown = (text: string) => JSON.stringify(text);

describe('a person’s name, by the server’s cases', () => {
  it.each(cases.personNames.valid.map((each) => [shown(each.typed), each] as const))(
    'takes %s, and sends it as the server keeps it',
    (_name, { typed, kept }) => {
      expect(nameProblem(typed)).toBeNull();
      expect(tidy(typed)).toBe(kept);
    },
  );

  it.each(cases.personNames.invalid.map((typed) => [shown(typed), typed] as const))(
    'refuses %s',
    (_name, typed) => {
      expect(nameProblem(typed)).not.toBeNull();
    },
  );
});

describe('a group’s name, by the server’s cases', () => {
  it.each(cases.groupNames.valid.map((each) => [shown(each.typed), each] as const))(
    'takes %s, and sends it as the server keeps it',
    (_name, { typed, kept }) => {
      expect(groupNameProblem(typed)).toBeNull();
      expect(tidy(typed)).toBe(kept);
    },
  );

  it.each(cases.groupNames.invalid.map((typed) => [shown(typed), typed] as const))(
    'refuses %s',
    (_name, typed) => {
      expect(groupNameProblem(typed)).not.toBeNull();
    },
  );
});

describe('what each refusal is', () => {
  it('names the problem with a person’s name', () => {
    expect(nameProblem('  ')).toBe('empty');
    expect(nameProblem('a'.repeat(41))).toBe('long');
    expect(nameProblem('李'.repeat(40))).toBeNull();
    expect(nameProblem('Sam!')).toBe('characters');
    expect(nameProblem('...')).toBe('noLetter');
    expect(nameProblem('O’Neill')).toBeNull();
    const mark = String.fromCodePoint(0x301);
    expect(nameProblem(`x${mark.repeat(3)}`)).toBeNull();
    expect(nameProblem(`x${mark.repeat(4)}`)).toBe('characters');
    expect(nameProblem(`${mark}a`)).toBe('characters');
  });

  it('names the problem with a group’s name', () => {
    expect(groupNameProblem('January, lads')).toBeNull();
    expect(groupNameProblem('Lads & lasses! 🍺')).toBeNull();
    expect(groupNameProblem('   ')).toBe('empty');
    expect(groupNameProblem(String.fromCodePoint(0x200b))).toBe('empty');
    expect(groupNameProblem('😀'.repeat(40))).toBeNull();
    expect(groupNameProblem('😀'.repeat(41))).toBe('long');
    expect(groupNameProblem('January\nlads')).toBe('characters');
    expect(groupNameProblem(`January${String.fromCodePoint(0x2028)}lads`)).toBe('characters');
    expect(groupNameProblem(`${String.fromCodePoint(0x202e)}sdal`)).toBe('characters');
  });

  it('composes what is typed (NFC) before it is counted and sent', () => {
    const decomposed = `Zo${'e'}${String.fromCodePoint(0x308)}`;
    expect(tidy(decomposed)).toBe('Zoë');
    expect(nameProblem(decomposed)).toBeNull();
  });
});

describe('the forfeit', () => {
  it('is one line of up to 120 characters, or nothing', () => {
    expect(forfeitProblem('Last place cooks dinner on 1 February.')).toBeNull();
    expect(forfeitProblem('')).toBeNull();
    expect(forfeitProblem('a'.repeat(120))).toBeNull();
    expect(forfeitProblem('a'.repeat(121))).toBe('long');
    expect(forfeitProblem('Cook\ndinner')).toBe('characters');
    expect(forfeitProblem(`Cook ${String.fromCodePoint(0x2066)}dinner`)).toBe('characters');
  });

  it('is sent tidied, and blank is none', () => {
    expect(forfeitToSend('  Last place cooks  ')).toBe('Last place cooks');
    expect(forfeitToSend('   ')).toBeNull();
  });
});

describe('a character that shows as nothing', () => {
  it('is every Default_Ignorable_Code_Point, written out, and nothing else', () => {
    const property = /\p{Default_Ignorable_Code_Point}/u;
    const differ: string[] = [];
    for (let code = 0; code <= 0x10ffff; code += 1) {
      const character = String.fromCodePoint(code);
      if (property.test(character) !== SHOWS_AS_NOTHING.test(character)) {
        differ.push(code.toString(16));
      }
    }
    expect(differ).toEqual([]);
  });
});
