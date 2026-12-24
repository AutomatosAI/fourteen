// The watch's generated Swift (scripts/watch-theme/swift.ts): it is what the app's sources write today, a
// sentence comes out as Swift can read it, and no word or colour is typed into the watch's own Swift
// (watch standard W9.4). Run `npx tsx scripts/generate-watch-theme.ts` when it is stale.

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { counted, countedBy, line, loud, loudIn } from '../../src/watch/look/line';
import { WATCH_WORDS } from '../../src/watch/look/strings';
import { swiftSentence, WATCH_FILES } from '../watch-theme/swift';

const ROOT = path.resolve(__dirname, '..', '..');
const read = (file: string) => readFileSync(path.join(ROOT, file), 'utf8');

describe('the watch’s generated Swift', () => {
  it.each(Object.keys(WATCH_FILES))('%s is what the app’s sources write today', (file) => {
    expect(read(file)).toBe(WATCH_FILES[file]?.());
  });

  it('has a sentence in one tone, in two, with something filled in, and for one of a thing', () => {
    expect(swiftSentence('a', 'Say "hi"')).toEqual(['  static let a = "Say \\"hi\\""']);
    expect(swiftSentence('b', `Not near. ${loud('Not sent.')}`)).toEqual([
      '  static let b = Said(.quiet("Not near. "), .loud("Not sent."))',
    ]);
    expect(swiftSentence('c', line({ who: 'text' }, ({ who }) => `Tell ${who}?`))).toEqual([
      '  static func c(who: String) -> String {',
      '    "Tell \\(who)?"',
      '  }',
    ]);
    expect(swiftSentence('d', counted(`${loud('1')} day`, `${loud('{}')} days`))).toEqual([
      '  static func d(_ count: Int) -> Said {',
      '    count == 1',
      '      ? Said(.loud("1"), .quiet(" day"))',
      '      : Said(.loud("\\(count)"), .quiet(" days"))',
      '  }',
    ]);
  });

  it('takes the phone’s own sentence, and says so when it is no longer there', () => {
    expect(countedBy((count) => `${count} ${count === 1 ? 'rep' : 'reps'}`)).toEqual({
      one: '1 rep',
      many: '{} reps',
    });
    expect(() => countedBy(() => 'none')).toThrow('how many');
    expect(() => loudIn('Noted.', 'Back on it')).toThrow('does not say');
  });
});

describe('the watch’s own Swift', () => {
  const all = ['targets/watch', 'targets/watch-widgets'].flatMap((folder) =>
    readdirSync(path.join(ROOT, folder), { recursive: true, encoding: 'utf8' })
      .map((file) => `${folder}/${file.split(path.sep).join('/')}`)
      .filter((file) => file.endsWith('.swift') && !file.includes('/Core/Tests/'))
      .filter((file) => !(file in WATCH_FILES) && !file.endsWith('Package.swift')),
  );
  const code = (file: string) =>
    read(file)
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
  // what the pictures alone are compiled with says nothing to anybody
  const isForPictures = (file: string) => code(file).trimStart().startsWith('#if PICTURES');
  const swift = all.filter((file) => !isForPictures(file));
  const drawn = swift.filter((file) => /\/(Look|Screens)\/|watch-widgets\//.test(file));

  it('has the screens and the face to look at', () => {
    expect(drawn.length).toBeGreaterThan(10);
  });

  it.each(drawn)('%s has no colour and no sentence typed into it', (file) => {
    const text = code(file);
    expect(text).not.toMatch(/Color\((?!\.clear)|#colorLiteral|\bUIColor|\.(red|orange|gray|white|black|yellow|green|blue|pink|purple|mint|teal|indigo|brown|cyan)\b/);
    // a sentence is a text with a space between two words, or one handed straight to Text
    expect(text).not.toMatch(/"[^"\n]*[A-Za-z’…]{2,} [A-Za-z’…]{2,}[^"\n]*"/);
    expect(text).not.toMatch(/Text\("|Label\("|Button\("|accessibilityLabel\("/);
  });

  it('says every word it has', () => {
    const said = swift.map(code).join('\n');
    const unsaid = Object.keys(WATCH_WORDS).filter((word) => !said.includes(`Words.${word}`));
    expect(unsaid).toEqual([]);
  });

  it('has one file for the pictures, no line of which is in a build that ships', () => {
    const pictures = all.filter(isForPictures);
    expect(pictures).toEqual(['targets/watch/Screens/Pictures.swift']);
    // each line of it is inside an #if that asks for PICTURES
    const outside = code(pictures[0] ?? '')
      .split(/^#if PICTURES\b[^\n]*$[\s\S]*?^#endif$/m)
      .join('');
    expect(outside.trim()).toBe('');
    // and nothing that a build is made from turns it on
    const setUp = ['app.json', 'app.config.js', 'eas.json', 'plugins/with-watch-app.js'];
    const targets = ['targets/watch/expo-target.config.js', 'targets/watch-widgets/expo-target.config.js'];
    expect([...setUp, ...targets].filter((file) => read(file).includes('PICTURES'))).toEqual([]);
  });
});
