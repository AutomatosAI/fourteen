// User-facing copy for Settings → About and the licence list (docs/app-standard.md rule 8.3). The
// package names, versions, licence ids and texts are the packages' own (licences.json); these are
// the words around them. No product name: the template's copies show the same words.

/** Settings → About: the version line (version.ts). */
export const ABOUT_COPY = Object.freeze({
  version: 'Version',
  /** The build's version is missing (a development build without app.json's version). */
  unknownVersion: 'Unknown',
  /** The app runs the code it was built with. */
  builtIn: 'built-in',
  /** The app runs an update it downloaded: 'update 1a2b3c4d'. */
  update: (shortId: string) => `update ${shortId}`,
});

export const LICENCES_COPY = Object.freeze({
  /** The section's name in Settings, after Account. */
  section: 'About',
  /** The row in Settings → About that opens the list. */
  row: 'Licences',
  rowHint: 'Lists the open-source software this app is built from, with each licence.',
  back: 'Back',
  eyebrow: 'Settings',
  title: 'Licences',
  /** Under the title: how many packages there are, and what a row does. */
  lede: (count: number) =>
    `This app is built from ${count} open-source packages. Open one to read its licence.`,
  /** Each package row's hint. */
  packageHint: 'Shows its licence.',
  /** A package that declares no licence: one the licence audit lets ship, with its reason. */
  noLicence: 'No licence declared',
  /** The sheet, for a package with no licence file of its own: it names the declared licence. */
  noFile: (licence: string) => `This package ships no licence file. Its licence is ${licence}.`,
  /** The sheet, for a package with neither a licence file nor a declared licence. */
  noFileOrLicence: 'This package ships no licence file and declares no licence.',
  /** The row above the packages: where the pictures and steps of the moves come from. */
  moves: 'Pictures and steps of the moves',
  movesSummary: 'wger, under open licences',
  movesHint: 'Shows where they come from and their licences.',
  movesText: [
    'Some moves show a picture or written steps from wger, an open exercise database (wger.de).',
    'The people who made them let anyone share them under one of these licences: CC BY-SA 3.0, CC BY-SA 4.0, CC BY 4.0, CC0 or ODbL.',
    'Under each one is who made it and its licence. Tap that line to read the licence’s address.',
    'Pictures are shown as they were made, whole. Steps are shown as plain text.',
  ].join('\n\n'),
  /** The row for the food data a recipe's calories come from (PRD-005 US-507). */
  foods: 'Food data on recipes',
  foodsSummary: 'wger and Open Food Facts, ODbL',
  foodsHint: 'Shows where it comes from and its licence.',
  foodsText: [
    'A recipe may show its calories and protein a portion. Fourteen works them out from the food data in its own copy of wger’s catalogue (wger.de), an open database of exercises and foods.',
    'Most of that food data comes from Open Food Facts (openfoodfacts.org), made by its contributors and shared under the Open Database License (ODbL). wger’s catalogue is shared under the same licence.',
    'Fourteen sends wger and Open Food Facts nothing about anyone. You can hide the figures in Settings: Show calories on recipes.',
  ].join('\n\n'),
  /** The sheet's close button. */
  close: 'Close',
});
