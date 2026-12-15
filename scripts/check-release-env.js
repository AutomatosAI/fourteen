// Release-env guard — runs on the EAS build server as the `eas-build-pre-install`
// hook, before anything is compiled. EXPO_PUBLIC_* values are inlined at build
// time, and `.env` is gitignored, so a cloud build only sees what the EAS
// environment (`eas env:create`) holds. Without this check a store build with
// no Clerk key or no server address compiles fine and ships a sign-in screen that
// cannot sign anyone in — exactly what App Review rejects as incomplete.
//
// production: missing must-haves FAIL the build. preview and the testers' profiles (testflight,
// android-apk, play-internal, play-closed): they warn only, so a device-pass build can still be
// made against test keys.
//
// One thing fails every checked profile: a server address that is set but is not a bare https
// address. The app refuses it the moment it starts (src/lib/env.ts isServerAddress, the same rule
// as below), so such a build could only ever crash at launch.
//
// One thing fails EVERY profile, a development, unknown or empty one too: an EXPO_PUBLIC_ value
// that is a secret. Such values are written into the JavaScript that ships, so a secret in one
// goes to every phone (it has happened to the template once). It is found by the variable's name, or
// by the way its value begins. The message names the variable and what it looks like, never the
// value or any part of it.
//
// One thing fails a build that reaches people (production, and the testers' profiles, which
// reach real people through TestFlight, an install link or a Play testing track) and warns in
// preview: an empty list of the AI companies the agents run on
// (src/consent/ai-companies.json). The consent step names them (PRD-001 6.12); the agents' models
// are set by the owner on Automatos, so the list is filled by hand before the first build anyone
// agrees to.
//
// It also runs in the update jobs (publish_update in .eas/workflows/), which export a
// bundle with no build and so no build hook. An update job sets no EAS_BUILD_PROFILE, so the
// profile is taken from the first argument when one is given. Node's built-ins only: the hook
// needs no install.

const fs = require('node:fs');

/** The names Expo writes into the bundle: everything under it is public by design. */
const PUBLIC_PREFIX = 'EXPO_PUBLIC_';

/**
 * Words that, in an EXPO_PUBLIC_ name, say the value is a secret. Each names something that is
 * never public: SECRET (a secret key, a client or webhook secret), PRIVATE_KEY (the private half
 * of a key pair), PASSWORD, AUTH_TOKEN (a service's own token, such as the crash reporter's
 * source-map upload token, SENTRY_AUTH_TOKEN). Not KEY or TOKEN alone: a publishable key is public
 * and named so (EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY), as is a DSN.
 */
const SECRET_NAME_WORDS = ['SECRET', 'PRIVATE_KEY', 'PASSWORD', 'AUTH_TOKEN'];

/** Starts the value with one of the prefixes. */
function startsWithOne(prefixes) {
  return (value) => prefixes.some((prefix) => value.startsWith(prefix));
}

/** A long run of the characters keys and tokens are written in (base64url). */
const KEY_RUN = '[A-Za-z0-9_-]';

/**
 * The EXPO_PUBLIC_ names allowed to hold a JSON Web Token, empty by default. Some stacks hand out
 * a token that is public by design (an anonymous client key, say). A name goes here only with a
 * comment beside it saying what the token is and why it is public: every other token is someone's
 * session or a server's key.
 * @type {readonly string[]}
 */
const PUBLIC_TOKEN_NAMES = [];

/**
 * How secret keys begin, by kind. A publishable key (pk_live_, pk_test_) and a DSN are public and
 * match none. A cloud access key id is matched with its length too (four capitals, then 16
 * capitals or digits), so a word such as a region name that happens to begin the same passes; a
 * generic sk- key and a cloud platform's API key likewise. The first kind a value matches is the
 * one named. A JSON Web Token is allowed only under a name in PUBLIC_TOKEN_NAMES.
 */
const SECRET_VALUE_SHAPES = [
  {
    kind: "a sign-in or payment provider's secret key",
    test: startsWithOne(['sk_live_', 'sk_test_']),
  },
  { kind: "a payment provider's restricted key", test: startsWithOne(['rk_live_', 'rk_test_']) },
  { kind: 'a webhook signing secret', test: startsWithOne(['whsec_']) },
  {
    kind: "a model provider's API key",
    test: startsWithOne(['sk-ant-', 'sk-proj-', 'sk-or-']),
  },
  { kind: "a code host's access token", test: startsWithOne(['ghp_', 'github_pat_', 'gho_']) },
  { kind: 'a cloud access key id', test: (value) => /^A(?:KI|SI)A[A-Z0-9]{16}/.test(value) },
  { kind: "a chat platform's bot or user token", test: startsWithOne(['xoxb-', 'xoxp-']) },
  { kind: "the platform's server key", test: startsWithOne(['ak_srv_']) },
  { kind: 'a PEM block (a private key or certificate)', test: startsWithOne(['-----BEGIN']) },
  {
    kind: 'a secret API key',
    test: (value) => new RegExp(`^sk-${KEY_RUN}{20,}`).test(value),
  },
  {
    kind: "a cloud platform's API key",
    test: (value) => new RegExp(`^AIza${KEY_RUN}{35}`).test(value),
  },
  { kind: 'a token from an Authorization header', test: (value) => /^bearer\s+\S/i.test(value) },
  {
    kind: 'a signed token (a JSON Web Token)',
    test: (value) => new RegExp(`^eyJ${KEY_RUN}*\\.${KEY_RUN}+\\.${KEY_RUN}*`).test(value),
    // allowed under a name in PUBLIC_TOKEN_NAMES
    publicUnderListedNames: true,
  },
];

const SHIPS_TO_EVERY_PHONE =
  ': an EXPO_PUBLIC_ value is written into the app every phone downloads, so it is never ' +
  'secret. Remove it from the EAS environment and rotate it where it was issued.';

const REQUIRED = [
  {
    name: 'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY',
    why: "sign-in (Fourteen's own Clerk application)",
    // a test-instance key in a store build: every user lands in the dev instance
    productionPrefix: 'pk_live_',
  },
  { name: 'EXPO_PUBLIC_SERVER_URL', why: "Fourteen's own server (server/)" },
  { name: 'EXPO_PUBLIC_PRIVACY_URL', why: 'the privacy policy, linked from the first screen' },
  { name: 'EXPO_PUBLIC_TERMS_URL', why: 'the Terms, linked from the first screen' },
];

/** The pages a build links to (src/lib/env.ts isPageAddress holds them to the same form). */
const PAGE_ADDRESSES = ['EXPO_PUBLIC_PRIVACY_URL', 'EXPO_PUBLIC_TERMS_URL'];
/** What never belongs in a page's address: a user name, a backslash, a space. */
const NEVER_IN_A_PAGE = /[@\\\s]/;

/** The consent step's list of AI companies (src/consent/ai-companies.json). */
const AI_COMPANIES_FILE = require.resolve('../src/consent/ai-companies.json');
/**
 * The testers' build profiles (eas.json): TestFlight, the Android APK by link and the two Play
 * testing tracks. Their builds reach real people, on test keys.
 */
const TESTER_PROFILES = ['testflight', 'android-apk', 'play-internal', 'play-closed'];
/** The profiles whose builds reach people who agree to the consent wording. */
const CONSENT_PROFILES = new Set(['production', ...TESTER_PROFILES]);

/** The one address a build is given (src/lib/env.ts holds it to the same form at launch). */
const SERVER_ADDRESSES = ['EXPO_PUBLIC_SERVER_URL'];
/** What never belongs in a server's address: a user name, a query, a fragment, a backslash. */
const NEVER_IN_AN_ADDRESS = ['@', '?', '#', '\\'];
/** A host written plainly (src/lib/host-text.ts): the labels, a strict dotted quad, IPv6. */
const HOST_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const HOST_MAX_LENGTH = 253;
const NUMBER_LABEL = /^(?:\d+|0x[0-9a-f]*)$/;
const OCTET = '(25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const DOTTED_QUAD = new RegExp(`^${OCTET}\\.${OCTET}\\.${OCTET}\\.${OCTET}$`);
const IPV6_LITERAL = /^\[[0-9a-f:.]+\]$/;

const STRICT_PROFILES = new Set(['production']);
/**
 * The profiles whose builds reach people (production and the testers'): there the privacy policy
 * and Terms addresses are required, missing or blank, as the AI companies are (checkConsentNames).
 */
const PAGES_REQUIRED_PROFILES = new Set(['production', ...TESTER_PROFILES]);
const CHECKED_PROFILES = new Set(['production', 'preview', ...TESTER_PROFILES]);

function requiredProblems(env, item, strict) {
  const value = (env[item.name] ?? '').trim();
  if (!value) return [`${item.name} is not set — needed for ${item.why}.`];
  const testKey = strict && item.productionPrefix && !value.startsWith(item.productionPrefix);
  return testKey
    ? [`${item.name} must be a production key (${item.productionPrefix}…) in a store build.`]
    : [];
}

/** The host as every parser reads it alike: src/lib/env.ts isPlainServerHost. */
function isPlainServerHost(host) {
  if (IPV6_LITERAL.test(host)) return true;
  const labels = host.split('.');
  if (host.length > HOST_MAX_LENGTH || !labels.every((label) => HOST_LABEL.test(label))) {
    return false;
  }
  return !NUMBER_LABEL.test(labels[labels.length - 1]) || DOTTED_QUAD.test(host);
}

/** https, a host and an optional port, and nothing more: src/lib/env.ts for a release build. */
function isServerAddress(value) {
  if (NEVER_IN_AN_ADDRESS.some((mark) => value.includes(mark))) return false;
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.hostname === '' || url.pathname !== '/') return false;
  // written as the parser reads it: the text itself is what every request is built on
  const asWritten = url.origin === (value.endsWith('/') ? value.slice(0, -1) : value);
  return asWritten && isPlainServerHost(url.hostname);
}

/** A server address that is set and is not one the app accepts: the variable's name, never its value. */
function addressProblems(env) {
  return SERVER_ADDRESSES.flatMap((name) => {
    const value = (env[name] ?? '').trim();
    if (!value || isServerAddress(value)) return [];
    return [
      `${name} must be the https address of the server and nothing more (no user name or ` +
        'password, no path, no query, no fragment): the app refuses it at launch.',
    ];
  });
}

/** A page's address as the app reads it (src/lib/env.ts isPageAddress). */
function isPageAddress(value) {
  if (NEVER_IN_A_PAGE.test(value)) return false;
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.hostname === '') return false;
  const written = /^https:\/\/([^/?#:]+)/.exec(value);
  return written !== null && written[1] === url.hostname && isPlainServerHost(url.hostname);
}

/** A page address that is set and is not one the app accepts: the name, never the value. */
function pageProblems(env) {
  return PAGE_ADDRESSES.flatMap((name) => {
    const value = (env[name] ?? '').trim();
    if (!value || isPageAddress(value)) return [];
    return [
      `${name} must be the https address of a page (no user name, space or backslash): ` +
        'the app refuses it at launch.',
    ];
  });
}

/** The AI companies the consent step names, as the repository holds them; [] if unreadable. */
function readAiCompanies(file = AI_COMPANIES_FILE) {
  try {
    const list = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(list)
      ? list.filter((name) => typeof name === 'string' && name.trim())
      : [];
  } catch {
    return [];
  }
}

const NO_AI_COMPANIES =
  'src/consent/ai-companies.json is empty: the consent step must name the AI companies the ' +
  "agents run on (PRD-001 6.12). Fill it from the agents' models on Automatos, with the " +
  "consent wording's version (src/consent/strings.ts), before a build anyone agrees to.";

/** The value as it ships: without the spaces or quotes pasted around it. */
function bareValue(value) {
  return (value ?? '').trim().replace(/^["']+/, '');
}

/** True when the value has the shape, and the shape is not allowed under this name. */
function giveaway(shape, name, bare, publicTokenNames) {
  const allowed = shape.publicUnderListedNames === true && publicTokenNames.includes(name);
  return !allowed && shape.test(bare);
}

/** What one EXPO_PUBLIC_ variable gives away, if anything: by its value first, then its name. */
function secretProblem(name, value, publicTokenNames) {
  const bare = bareValue(value);
  if (!bare) return [];
  const shape = SECRET_VALUE_SHAPES.find((candidate) =>
    giveaway(candidate, name, bare, publicTokenNames),
  );
  if (shape) return [`${name} looks like ${shape.kind}${SHIPS_TO_EVERY_PHONE}`];
  const unprefixed = name.slice(PUBLIC_PREFIX.length).toUpperCase();
  const word = SECRET_NAME_WORDS.find((candidate) => unprefixed.includes(candidate));
  return word ? [`${name} is named as a secret (it says ${word})${SHIPS_TO_EVERY_PHONE}`] : [];
}

/** Every set EXPO_PUBLIC_ variable that is, or looks like, a secret: its name, never its value. */
function publicSecretProblems(env, publicTokenNames = PUBLIC_TOKEN_NAMES) {
  return Object.keys(env)
    .filter((name) => name.startsWith(PUBLIC_PREFIX))
    .sort()
    .flatMap((name) => secretProblem(name, env[name], publicTokenNames));
}

/**
 * Pure check over an env map — returns `{ errors, warnings }` as message lists. A secret in an
 * EXPO_PUBLIC_ value is an error in every profile, checked or not. For a profile that is not
 * strict (store-bound), `errors` holds besides only what the app itself would refuse at launch: a
 * server or page address it cannot take. publicTokenNames is PUBLIC_TOKEN_NAMES; a test may give
 * another list. The consent step's AI companies are checkConsentNames's, beside it.
 */
function checkReleaseEnv(env, profile, publicTokenNames = PUBLIC_TOKEN_NAMES) {
  const leaked = publicSecretProblems(env, publicTokenNames);
  if (!CHECKED_PROFILES.has(profile)) return { errors: leaked, warnings: [] };
  const strict = STRICT_PROFILES.has(profile);
  const pagesRequired = PAGES_REQUIRED_PROFILES.has(profile);
  const isPage = (item) => PAGE_ADDRESSES.includes(item.name);
  const problemsOf = (items) => items.flatMap((item) => requiredProblems(env, item, strict));
  const pages = problemsOf(REQUIRED.filter(isPage));
  const others = problemsOf(REQUIRED.filter((item) => !isPage(item)));
  const refused = [...addressProblems(env), ...pageProblems(env)];
  if (strict) return { errors: [...leaked, ...others, ...pages, ...refused], warnings: [] };
  return pagesRequired
    ? { errors: [...leaked, ...pages, ...refused], warnings: others }
    : { errors: [...leaked, ...refused], warnings: [...others, ...pages] };
}

/**
 * The consent step's AI companies (src/consent/ai-companies.json): an empty list fails a build
 * that reaches people who agree to the wording (production, testflight) and warns in preview;
 * any other profile is not asked. `companies` is the repository's list unless a test gives one.
 */
function checkConsentNames(profile, companies = readAiCompanies()) {
  if (companies.length > 0 || !CHECKED_PROFILES.has(profile)) return { errors: [], warnings: [] };
  return CONSENT_PROFILES.has(profile)
    ? { errors: [NO_AI_COMPANIES], warnings: [] }
    : { errors: [], warnings: [NO_AI_COMPANIES] };
}

/** The profile to check: the first argument when one is given (an update job), else the build's. */
function profileFrom(argv, env) {
  const given = (argv[2] ?? '').trim();
  return given || (env.EAS_BUILD_PROFILE ?? '');
}

// CLI output goes to stdout/stderr directly: eslint's no-console holds everywhere
// but src/lib/logger.ts, and a build hook has no app logger.
function say(stream, message) {
  stream.write(`[release-env] ${message}\n`);
}

function main() {
  const profile = profileFrom(process.argv, process.env);
  const found = checkReleaseEnv(process.env, profile);
  const consent = checkConsentNames(profile);
  const errors = [...found.errors, ...consent.errors];
  const warnings = [...found.warnings, ...consent.warnings];
  for (const message of warnings) say(process.stderr, `warning: ${message}`);
  if (errors.length === 0) {
    say(process.stdout, `ok for profile "${profile || 'none'}"`);
    return;
  }
  for (const message of errors) say(process.stderr, `error: ${message}`);
  const leaked = publicSecretProblems(process.env).length;
  if (leaked > 0) {
    say(
      process.stderr,
      `${leaked} EXPO_PUBLIC_ value(s) above may already be in a bundle that was built or ` +
        'published: rotate each one, whatever this run does.',
    );
  }
  if (found.errors.length > leaked) {
    say(
      process.stderr,
      `set the missing values with \`eas env:create --environment ${profile}\` ` +
        '(see README, human steps) and rebuild.',
    );
  }
  process.exit(1);
}

module.exports = {
  checkConsentNames,
  checkReleaseEnv,
  isPageAddress,
  isServerAddress,
  profileFrom,
  readAiCompanies,
  PUBLIC_TOKEN_NAMES,
  TESTER_PROFILES,
};

if (require.main === module) main();
