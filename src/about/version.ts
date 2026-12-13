// The version Settings → About shows, as data (PRD-001 §4.7 Account: 'version'): app.json's version,
// the iOS build number and the code the app runs (built in, or a downloaded update). Kept from the
// template's Privacy & legal section, whose links and crash-report switch are not in Fourteen yet
// (TEMPLATE.md). Pure.

import { ABOUT_COPY } from './strings';

export type VersionInput = {
  /** app.json's version, as the binary carries it; blank when the config has none. */
  readonly appVersion: string | null | undefined;
  /** The iOS CFBundleVersion; null where the platform reports none. */
  readonly buildNumber: string | null | undefined;
  /** The downloaded update the app runs; null while it runs the code it was built with. */
  readonly updateId: string | null | undefined;
};

/** The first group of the update's UUID: enough to tell two updates apart in a bug report. */
export const SHORT_UPDATE_ID_LENGTH = 8;

/** '1.0.0 (42) · update 1a2b3c4d', '1.0.0 (42) · built-in', or '1.0.0 · built-in' with no build. */
export function versionLabel({ appVersion, buildNumber, updateId }: VersionInput): string {
  const version = appVersion?.trim() || ABOUT_COPY.unknownVersion;
  const build = buildNumber?.trim();
  const update = updateId?.trim();
  const code = update
    ? ABOUT_COPY.update(update.slice(0, SHORT_UPDATE_ID_LENGTH))
    : ABOUT_COPY.builtIn;
  return `${build ? `${version} (${build})` : version} · ${code}`;
}
