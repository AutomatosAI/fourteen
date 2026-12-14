// The help a safety card names (US-121): the emergency number for the phone's region and one help
// line where the app has a checked one, else the worldwide directory, opened in the system
// browser. The region is read from the phone's language setting (Intl, en-IE → IE) because no
// native module may be added for it: a phone set to another region's English gets that region's
// numbers, and one with no region gets "your local emergency number". The numbers are data
// (help.json), checked and dated in docs/safety.md. Pure.

import { z } from 'zod';

import help from './help.json';

const Numbers = z.array(z.string().min(1)).min(1);
const LineSchema = z.object({
  name: z.string().min(1),
  number: z.string().min(1),
  about: z.string(),
});

const HelpSchema = z.object({
  emergency: z.object({ eu: Numbers }).catchall(Numbers),
  euRegions: z.array(z.string().length(2)),
  helpLines: z.record(z.string().length(2), LineSchema),
  directory: z.object({
    name: z.string().min(1),
    address: z.string().url().startsWith('https://'),
  }),
});

const HELP = HelpSchema.parse(help);

export type HelpLine = z.infer<typeof LineSchema>;

export type Help = Readonly<{
  /** The region's emergency numbers; empty when the app cannot tell (the words say "local"). */
  emergency: readonly string[];
  /** The region's help line; null where the app has none (the directory instead). */
  line: HelpLine | null;
  directory: Readonly<{ name: string; address: string }>;
}>;

const REGION = /^[a-z]{2,3}(?:[-_][A-Za-z]{4})?[-_]([A-Z]{2})\b/;

/** The region of a locale such as "en-IE" or "pt_PT"; null when it names none. */
export function regionOf(locale: string): string | null {
  return REGION.exec(locale)?.[1] ?? null;
}

/** The phone's locale as Intl reads it; empty when it cannot be read. */
export function phoneLocale(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale;
  } catch {
    return '';
  }
}

function emergencyOf(region: string | null): readonly string[] {
  if (region === null) return [];
  const own = HELP.emergency[region];
  if (own !== undefined && region !== 'eu') return own;
  return HELP.euRegions.includes(region) ? HELP.emergency.eu : [];
}

export function helpFor(region: string | null): Help {
  return {
    emergency: emergencyOf(region),
    line: region === null ? null : (HELP.helpLines[region] ?? null),
    directory: HELP.directory,
  };
}
