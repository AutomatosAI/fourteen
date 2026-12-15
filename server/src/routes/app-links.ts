// GET /.well-known/assetlinks.json and GET /.well-known/apple-app-site-association: the two files
// Android and iOS read from this server's host before they let the app open an invite link
// (`<INVITE_LINK_BASE_URL>/j/{code}`) itself instead of the browser. No sign-in, no redirect, behind
// the per-address limit like the other open routes. Neither is HTML: JSON as the platforms want it,
// `Content-Type: application/json` exactly (no charset), with `nosniff`.
//
// - assetlinks.json: one statement letting the Android app handle every link on this host. Its
//   certificates are ANDROID_CERT_SHA256 (the EAS upload key's and Google Play's app signing key's:
//   they differ, and a phone checks the one the installed app was signed with). Not set: an empty
//   list, which verifies no app, so links open the /j/ page in the browser.
// - apple-app-site-association: the iOS app (team id and bundle id) opens /j/* only. iOS 17 is the
//   app's minimum, so `components` alone, never the older `paths`.
//
// The /j/{code} page itself stays as it is (routes/invite-page.ts): a phone without the app gets it.
// Cache-Control is an hour: Apple's CDN and Google's verifier fetch these files on their own
// schedules, and an hour bounds how long any cache in between can serve a list from before a
// certificate was added, without asking this server on every check.

import type { RequestHandler, Response } from 'express';

/** The app's ids. Public: app.json `android.package` and `ios.bundleIdentifier`, eas.json's
 * `appleTeamId`; src/__tests__/app-links.test.ts holds them equal to those files. */
export const ANDROID_PACKAGE = 'com.automatos.fourteen';
export const IOS_TEAM_ID = 'KGVA9933BG';
export const IOS_BUNDLE_ID = 'com.automatos.fourteen';
export const IOS_APP_ID = `${IOS_TEAM_ID}.${IOS_BUNDLE_ID}`;
/** The links the app opens: the invite link's path (app.ts mounts the page at /j/:code). */
export const APP_LINK_PATH = '/j/*';

export const APP_LINK_CACHE = 'public, max-age=3600';

/** The assetlinks.json statement list for these certificates. */
export function assetLinksOf(fingerprints: readonly string[]): unknown {
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: ANDROID_PACKAGE, sha256_cert_fingerprints: [...fingerprints] },
    },
  ];
}

export const APPLE_APP_SITE_ASSOCIATION = Object.freeze({
  applinks: { details: [{ appIDs: [IOS_APP_ID], components: [{ '/': APP_LINK_PATH, comment: 'invite links' }] }] },
});

/** The type is set on Node's own response, and the body sent as bytes: Express's `set` and a string
 * body would each add a charset to it. */
function sendJson(res: Response, body: Buffer): void {
  res.setHeader('Content-Type', 'application/json');
  res.status(200).set({ 'Cache-Control': APP_LINK_CACHE, 'X-Content-Type-Options': 'nosniff' }).send(body);
}

export function assetLinks(fingerprints: readonly string[]): RequestHandler {
  const body = Buffer.from(JSON.stringify(assetLinksOf(fingerprints)));
  return (_req, res) => sendJson(res, body);
}

const AASA_BODY = Buffer.from(JSON.stringify(APPLE_APP_SITE_ASSOCIATION));

export const appleAppSiteAssociation: RequestHandler = (_req, res) => sendJson(res, AASA_BODY);
