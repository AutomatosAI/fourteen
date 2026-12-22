// What a secret looks like in a built Android app (scan-apk.mjs): the platform's server key, Clerk's
// secret key and a webhook signing secret. A publishable key (pk_) is public and matches none.
// scripts/check-no-keys.mjs looks for the same three in the repository's text, where a key stands on
// its own; scripts/check-release-env.js holds the wider list for one variable's whole value. In a
// built file nothing is asked of the byte before a key: Android's DEX writes a string's length
// there, which can read as a letter or a digit, and Hermes packs a bundle's strings with nothing
// between them.
//
// That packing gives Clerk's key a test of its own. Clerk's library puts the bare words sk_test_ and
// sk_live_ in every bundle, and the string packed behind one passes for a key two times in five. A
// key is random and a bundle's words are not: the 40 characters behind the prefix must hold a digit
// and change between digits, small and capital letters at least 14 times. Measured on every string
// of two real bundles (22 Dec 2026), that is a false alarm in about one build in a hundred, and one
// real key in 800 missed. So a "clerk key" found in index.android.bundle is read by hand before
// anything else: look at what stands behind sk_test_ and sk_live_ there.

const CLERK_KEY = /sk_(?:live|test)_(?=([0-9A-Za-z]{40}))/gi;
const LEAST_CHANGES = 14;

function kindOf(char) {
  if (char <= '9') return 'digit';
  return char <= 'Z' ? 'capital' : 'small';
}

/** Whether letters and digits look random: words hold few digits, and seldom change kind. */
function looksRandom(text) {
  const kinds = [...text].map(kindOf);
  const changes = kinds.filter((kind, index) => index > 0 && kind !== kinds[index - 1]);
  return kinds.includes('digit') && changes.length >= LEAST_CHANGES;
}

const holds = (shape) => (text) => shape.test(text);

/** Each kind of key, and whether a text holds one. */
export const KEY_SHAPES = Object.freeze([
  { kind: 'automatos', test: holds(/ak_(?:srv|pub|prod)_[0-9A-Za-z]{16,}/i) },
  {
    kind: 'clerk',
    test: (text) => [...text.matchAll(CLERK_KEY)].some(([, body]) => looksRandom(body)),
  },
  { kind: 'webhook', test: holds(/whsec_[0-9A-Za-z+/]{16,}/i) },
]);
