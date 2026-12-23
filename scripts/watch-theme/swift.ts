// The three Swift files the watch gets from the app's own sources (watch standard W9.4): its words and
// the dots its digits are made of (Core, so its tests can read them), its colours (Look), and the face's
// share of all of it. The watch is Swift and cannot read TypeScript, so these are its copies, and
// scripts/__tests__/watch-theme.test.ts fails when one is stale. Pure: returns the texts.

import { DEFAULT_LOOK, LOOK_IDS } from '../../src/styles/tokens/looks';
import { WATCH_INK } from '../../src/styles/tokens/watch';
import { dotsOf, GLYPH_COLUMNS, GLYPH_ROWS } from '../../src/today/dot-numerals';
import {
  isTwoTone,
  tones,
  type Counted,
  type Line,
  type Sentence,
} from '../../src/watch/look/line';
import {
  FACE_NOTE_KEY,
  FACE_NOTE_VERSION,
  FACE_START_KIND,
  FACE_START_LINK,
  FACE_WEEK_KIND,
  WATCH_APP_GROUP,
} from '../../src/watch/look/names';
import { WATCH_PAINT, WATCH_PAINT_NAMES } from '../../src/watch/look/paint';
import { FACE_WORDS, WATCH_WORDS } from '../../src/watch/look/strings';
import { swiftColour, swiftString } from '../widget-theme/swift';

export const WORDS_PATH = 'targets/watch/Core/Sources/FourteenCore/Words.swift';
export const PAINT_PATH = 'targets/watch/Look/Generated.swift';
export const FACE_PATH = 'targets/watch-widgets/Generated.swift';

const SWIFT_TYPES = Object.freeze({ text: 'String', count: 'Int' });
const HOLE = /\u0001(\w+)\u0001/g;
const hole = (name: string) => `\u0001${name}\u0001`;

/** A string literal with what is filled in as Swift fills it in. */
const filled = (text: string) => swiftString(text).replace(HOLE, '\\($1)');

/** The value of a sentence: a String, or a Said when part of it is loud. */
function value(sentence: string, isSaid: boolean): string {
  if (!isSaid) return filled(sentence);
  const parts = tones(sentence).map(
    ({ text, isLoud }) => `.${isLoud ? 'loud' : 'quiet'}(${filled(text)})`,
  );
  return `Said(${parts.join(', ')})`;
}

const isLine = (sentence: Sentence): sentence is Line =>
  typeof sentence === 'object' && 'takes' in sentence;
const typeOf = (isSaid: boolean) => (isSaid ? 'Said' : 'String');

function lineFunc(name: string, { takes, says }: Line): string[] {
  const text = says(Object.fromEntries(Object.keys(takes).map((key) => [key, hole(key)])));
  const given = Object.entries(takes).map(([key, kind]) => `${key}: ${SWIFT_TYPES[kind]}`);
  const isSaid = isTwoTone(text);
  return [
    `  static func ${name}(${given.join(', ')}) -> ${typeOf(isSaid)} {`,
    `    ${value(text, isSaid)}`,
    '  }',
  ];
}

function countedFunc(name: string, { one, many }: Counted): string[] {
  const isSaid = isTwoTone(one) || isTwoTone(many);
  return [
    `  static func ${name}(_ count: Int) -> ${typeOf(isSaid)} {`,
    `    count == 1`,
    `      ? ${value(one, isSaid)}`,
    `      : ${value(many.replace('{}', hole('count')), isSaid)}`,
    '  }',
  ];
}

/** One sentence as a member of a Swift enum. */
export function swiftSentence(name: string, sentence: Sentence): string[] {
  if (typeof sentence === 'string') {
    return [`  static let ${name} = ${value(sentence, isTwoTone(sentence))}`];
  }
  return isLine(sentence) ? lineFunc(name, sentence) : countedFunc(name, sentence);
}

function wordsEnum(name: string, words: Readonly<Record<string, Sentence>>): string[] {
  const members = Object.entries(words).flatMap(([key, sentence]) => swiftSentence(key, sentence));
  return [`enum ${name} {`, ...members, '}'];
}

/** The nought with nothing in it, as the watch's frames have it: in dots this small the phone's, which has
    a stroke across it, reads as an 8. */
const NOUGHT = ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'];

/** The digits' dots, each row's five as a text: the app draws them from the same grid, but for the nought. */
function dotsEnum(name: string): string[] {
  const digits = Array.from({ length: 10 }, (_, digit) => {
    if (digit === 0) return `    [${NOUGHT.map(swiftString).join(', ')}],`;
    const dots = dotsOf(digit);
    const rows = Array.from({ length: GLYPH_ROWS }, (_row, row) =>
      dots
        .filter((dot) => dot.row === row)
        .map((dot) => (dot.lit ? '#' : '.'))
        .join(''),
    );
    return `    [${rows.map(swiftString).join(', ')}],`;
  });
  return [
    `enum ${name} {`,
    `  static let columns = ${GLYPH_COLUMNS}`,
    `  static let rows = ${GLYPH_ROWS}`,
    '  static let digits = [',
    ...digits,
    '  ]',
    '}',
  ];
}

function inkEnum(name: string, inks: Readonly<Record<string, string>>): string[] {
  return [
    `enum ${name} {`,
    ...Object.entries(inks).map(([ink, hex]) => `  static let ${ink} = ${swiftColour(hex)}`),
    '}',
  ];
}

/** Each look's colours, and the default's for a look this watch does not know. */
function paintStruct(name: string): string[] {
  const cases = LOOK_IDS.flatMap((look) => [
    `    case ${swiftString(look)}:`,
    `      return ${name}(`,
    WATCH_PAINT_NAMES.map((one) => `        ${one}: ${swiftColour(WATCH_PAINT[look][one])}`).join(
      ',\n',
    ),
    '      )',
  ]);
  return [
    `struct ${name}: Equatable {`,
    ...WATCH_PAINT_NAMES.map((one) => `  let ${one}: Color`),
    '',
    `  static let ordinary = of(look: ${swiftString(DEFAULT_LOOK)})`,
    '',
    `  static func of(look: String) -> ${name} {`,
    '    switch look {',
    ...cases,
    '    default:',
    `      return ordinary`,
    '    }',
    '  }',
    '}',
  ];
}

const head = (from: string) => [
  `// Generated from ${from}.`,
  '// Never edited by hand: run `npx tsx scripts/generate-watch-theme.ts`.',
  '// scripts/__tests__/watch-theme.test.ts fails when it is stale.',
  '',
];
const file = (...parts: readonly (readonly string[])[]) =>
  `${parts.map((part) => part.join('\n')).join('\n')}\n`;

/** Words.swift: no more than Foundation's String, so the tests on Linux read it. */
export function wordsSwift(): string {
  return file(
    head('src/watch/look/strings.ts and src/today/dot-numerals.ts'),
    wordsEnum('Words', WATCH_WORDS),
    ['', ...dotsEnum('DotGlyph')],
  );
}

export function paintSwift(): string {
  return file(
    head('src/watch/look/paint.ts and src/styles/tokens/watch.ts'),
    ['import SwiftUI', ''],
    inkEnum('Ink', WATCH_INK),
    ['', ...paintStruct('WatchPaint')],
  );
}

const { ground, full, quiet, unlitLine, downFull, downQuiet, downLine } = WATCH_INK;

/** Every name starts with Face, so that these files can stand beside the app's own for a picture. */
export function faceSwift(): string {
  return file(
    head('src/watch/look and src/today/dot-numerals.ts'),
    ['import SwiftUI', '', 'enum FaceNames {'],
    [
      `  static let appGroup = ${swiftString(WATCH_APP_GROUP)}`,
      `  static let noteKey = ${swiftString(FACE_NOTE_KEY)}`,
      `  static let noteVersion = ${FACE_NOTE_VERSION}`,
      `  static let weekKind = ${swiftString(FACE_WEEK_KIND)}`,
      `  static let startKind = ${swiftString(FACE_START_KIND)}`,
      `  static let startLink = URL(string: ${swiftString(FACE_START_LINK)})!`,
      '}',
      '',
    ],
    wordsEnum('FaceWords', FACE_WORDS),
    ['', ...inkEnum('FaceInk', { ground, full, quiet, unlitLine, downFull, downQuiet, downLine })],
    ['', ...paintStruct('FacePaint')],
    ['', ...dotsEnum('FaceDotGlyph')],
  );
}

export const WATCH_FILES: Readonly<Record<string, () => string>> = Object.freeze({
  [WORDS_PATH]: wordsSwift,
  [PAINT_PATH]: paintSwift,
  [FACE_PATH]: faceSwift,
});
