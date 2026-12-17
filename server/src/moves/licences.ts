// The licences a picture or steps from wger may carry (PRD-004 US-414): the five wger lists at
// /api/v2/license/, by the short name it gives each, with the address this server shows for it. The
// address is this file's own, never the one wger sent. Anything under another licence is not used.

/** The credit's name when wger names no author. */
export const NO_AUTHOR = 'wger contributors';
/** The longest author text a credit holds: past it, cut with an ellipsis (the source names them all). */
export const AUTHOR_MAX = 300;

const ADDRESSES: ReadonlyMap<string, string> = new Map([
  ['CC-BY-SA 3', 'https://creativecommons.org/licenses/by-sa/3.0/deed.en'],
  ['CC-BY-SA 4', 'https://creativecommons.org/licenses/by-sa/4.0/deed.en'],
  ['CC-BY 4', 'https://creativecommons.org/licenses/by/4.0/'],
  ['CC0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
  ['ODbL', 'https://opendatacommons.org/licenses/odbl/'],
]);

export const LICENCES: readonly string[] = [...ADDRESSES.keys()];

/** The licence's address, or null for one Fourteen does not use. */
export const licenceAddressOf = (licence: string): string | null => ADDRESSES.get(licence) ?? null;
