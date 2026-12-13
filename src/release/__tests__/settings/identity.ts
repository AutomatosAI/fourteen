// Who this app is, as the release audits pin it (test-only). Each value here is the one the audits
// hold app.json, eas.json, the store files and the workflows to: a change to one of those files
// fails its audit until the value here changes with it. Where an audit reads a value from app.json
// itself (the outside-link test reads the scheme here, the bundle id there), it is not repeated.
//
// null is a value Fourteen does not have yet: no site or legal pages, no universal links, no EAS
// project and no App Store Connect app. Each is listed in TEMPLATE.md, 'Owed before a device
// build', and the audit that reads it pins its absence until it arrives.

import { frozen } from './types';

export const APP_IDENTITY = frozen({
  /** package.json's name: the release audits refuse to run from any other package. */
  packageName: 'fourteen',
  /** app.json's name, which every usage string carries. */
  name: 'Fourteen',
  /** app.json's slug, scheme and version. */
  slug: 'fourteen',
  scheme: 'fourteen',
  version: '1.0.0',
  /** The iOS bundle id and the Android package: one id on both stores. */
  bundleId: 'com.automatos.fourteen',
  /** The EAS link and the App Store Connect ids (public identifiers, not secrets). The Apple team
   * is the one the template's builds sign with; the rest is owed (TEMPLATE.md). */
  eas: {
    owner: null,
    projectId: null,
    appleTeamId: 'KGVA9933BG',
    ascAppId: null,
  },
  /** The public address of this repository, the update job's second way to read main's head. */
  publicRepository: 'https://github.com/AutomatosAI/fourteen.git',
  /** The icons' and the splash's grounds as bytes, and the splash mark's width in points:
   * Fourteen's near-black #0A0A0B in both modes (assets/brand/SOURCES.md). */
  brand: {
    lightGround: [0x0a, 0x0a, 0x0b],
    darkGround: [0x0a, 0x0a, 0x0b],
    splashImageWidth: 220,
  },
} as const);
