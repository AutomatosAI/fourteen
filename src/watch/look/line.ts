// How the watch's words are written down so that a script can give them to Swift
// (scripts/watch-theme/swift.ts), which cannot run a function of ours. A sentence is a text, a line with
// something filled in, or a line that is one thing for 1 and another for the rest. What is loud in it is
// marked: two tones make one sentence (watch standard W2.2). Pure.

const LOUD_FROM = '\u0002';
const LOUD_TO = '\u0003';

export type Taken = 'text' | 'count';
type Given<T extends Readonly<Record<string, Taken>>> = Readonly<Record<keyof T, string>>;

/** A line with something filled in: what it takes, by name, and what it then says. */
export type Line = Readonly<{
  takes: Readonly<Record<string, Taken>>;
  says: (given: Readonly<Record<string, string>>) => string;
}>;

/** What is said of one, and of any other number (`{}` is the number). */
export type Counted = Readonly<{ one: string; many: string }>;

export type Sentence = string | Line | Counted;

/** The part of a sentence in full ink; the rest is quiet. */
export function loud(text: string): string {
  return `${LOUD_FROM}${text}${LOUD_TO}`;
}

/** The phone's own sentence with its fact loud: fails when the phone's no longer says it. */
export function loudIn(sentence: string, fact: string): string {
  if (!sentence.includes(fact)) throw new Error(`“${sentence}” does not say “${fact}”`);
  return sentence.replace(fact, loud(fact));
}

export function line<const T extends Readonly<Record<string, Taken>>>(
  takes: T,
  says: (given: Given<T>) => string,
): Line {
  return Object.freeze({ takes, says: says as Line['says'] });
}

export function counted(one: string, many: string): Counted {
  return Object.freeze({ one, many });
}

/** Any number that is not 1, and in none of the app's words. */
const SOME = 7_000_007;

/** The same from a function of the phone's: read at one and at some other number. */
export function countedBy(says: (count: number) => string): Counted {
  const many = says(SOME);
  if (!many.includes(String(SOME))) throw new Error(`“${many}” does not say how many`);
  return counted(says(1), many.replace(String(SOME), '{}'));
}

export type Tone = Readonly<{ text: string; isLoud: boolean }>;

/** A sentence in its tones, in order; one tone when nothing in it is marked. */
export function tones(sentence: string): readonly Tone[] {
  return sentence
    .split(LOUD_FROM)
    .flatMap((part, index) => {
      if (index === 0) return [{ text: part, isLoud: false }];
      const [said = '', after = ''] = part.split(LOUD_TO);
      return [
        { text: said, isLoud: true },
        { text: after, isLoud: false },
      ];
    })
    .filter((tone) => tone.text !== '');
}

export const isTwoTone = (sentence: string) => sentence.includes(LOUD_FROM);
