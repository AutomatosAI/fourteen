// What a build takes from its EAS environment and app.json cannot hold (app.config.js applies it).
// app.json stays the config every audit reads; this adds three things, each only when the build's
// environment has its value, so a build without them still builds and an iOS build without them is
// exactly app.json's:
//
// - android.googleServicesFile, from GOOGLE_SERVICES_JSON: an EAS file variable, whose value at
//   build time is the path of the uploaded google-services.json (Firebase). Without it the build has
//   no Firebase and Android gives the phone no push token: the app works, with no push. The file is
//   never in the repository (docs/release/android.md, Push).
// - The invite links' claim on the server's host, from EXPO_PUBLIC_SERVER_URL (the address the app
//   already calls, src/lib/env.ts): on Android an auto-verified intent filter for
//   https://<host>/j/..., which the server proves with /.well-known/assetlinks.json. The app
//   routes the link (src/navigation/outside-links.ts). Only a plain https host on the default port
//   is claimed: App Links and universal links verify nothing else, and a development build's http
//   server is never claimed.
// - On iOS the associated domain applinks:<host>, proved by /.well-known/apple-app-site-association
//   (server/src/routes/app-links.ts), only when IOS_ASSOCIATED_DOMAINS is "true" as well. The
//   entitlement needs the Associated Domains capability on the App ID, which builds made with
//   EXPO_NO_CAPABILITY_SYNC=1 never tick: an iOS build with the entitlement and no capability fails
//   to sign. So the setting is added on EAS only after the owner has ticked it
//   (docs/release/android.md, iPhone: universal links); until then the iOS config, and its
//   fingerprint, are app.json's.
//
// Pure: no file is read and nothing is written; config plugins and app.json are left as they are.

/** The path the invite page sits under on the server (server/src/app.ts, GET /j/:code). */
const INVITE_PATH_PREFIX = '/j/';
/**
 * A domain name: letters, digits, dots and hyphens, two labels or more, and a last label with a
 * letter in it (an IP address cannot be verified as an App Link or a universal link).
 */
const PLAIN_HOST = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/;

/** A value set and not blank, trimmed; null otherwise. */
function present(value) {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

/** The host invite links are claimed on: the server's, when it is a plain https host; else null. */
function inviteLinkHost(environment) {
  const address = present(environment.EXPO_PUBLIC_SERVER_URL);
  if (address === null) return null;
  let url;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.port !== '' || url.username !== '' || url.password !== '') {
    return null;
  }
  const host = url.hostname;
  return PLAIN_HOST.test(host) ? host : null;
}

/** The value that turns the iOS associated domain on: IOS_ASSOCIATED_DOMAINS=true. */
const ASSOCIATED_DOMAINS_ON = 'true';

/** Whether the build says the App ID has the Associated Domains capability. */
function associatedDomainsOn(environment) {
  return present(environment.IOS_ASSOCIATED_DOMAINS)?.toLowerCase() === ASSOCIATED_DOMAINS_ON;
}

/** The path of google-services.json the build was given; null when it was given none. */
function googleServicesPath(environment) {
  return present(environment.GOOGLE_SERVICES_JSON);
}

/** The Android filter that opens https://<host>/j/... in the app once the host is verified. */
function appLinkFilter(host) {
  return {
    action: 'VIEW',
    autoVerify: true,
    data: [{ scheme: 'https', host, pathPrefix: INVITE_PATH_PREFIX }],
    category: ['BROWSABLE', 'DEFAULT'],
  };
}

function withAndroid(android, host, servicesFile) {
  const next = { ...android };
  if (servicesFile !== null) next.googleServicesFile = servicesFile;
  if (host !== null) next.intentFilters = [...(android.intentFilters ?? []), appLinkFilter(host)];
  return next;
}

function withIos(ios, host) {
  if (host === null) return ios;
  return { ...ios, associatedDomains: [...(ios.associatedDomains ?? []), `applinks:${host}`] };
}

/** The config with what the environment gives added; a new object, the input left as it was. */
function withBuildEnvironment(config, environment) {
  const host = inviteLinkHost(environment);
  const servicesFile = googleServicesPath(environment);
  const iosHost = associatedDomainsOn(environment) ? host : null;
  return {
    ...config,
    android: withAndroid(config.android ?? {}, host, servicesFile),
    ...(iosHost === null ? {} : { ios: withIos(config.ios ?? {}, iosHost) }),
  };
}

module.exports = {
  ASSOCIATED_DOMAINS_ON,
  INVITE_PATH_PREFIX,
  associatedDomainsOn,
  appLinkFilter,
  googleServicesPath,
  inviteLinkHost,
  withBuildEnvironment,
};
