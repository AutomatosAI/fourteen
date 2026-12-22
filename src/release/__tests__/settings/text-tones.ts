// The text tone audit's true negatives (text-tones.test.ts, rules 2.1 and 1.4): each a file and the
// exact colours it hands Text there, reviewed, with its reason. Outside src/ui/ a feature names a
// tone, never a colour; what is listed here paints what no shared tone names. A new colour fails
// the audit until it is a tone or is listed here with a reason; a listed one that is gone fails it
// too. The template's styles' own chrome (its STYLE_CHROME list) went with those styles.

export type AllowedColour = Readonly<{
  file: string;
  /** The colours as the audit reads them: 'color: vars.tx', or 'color' written alone. */
  texts: readonly string[];
  reason: string;
}>;

const allow = (file: string, reason: string, ...texts: string[]): AllowedColour =>
  Object.freeze({ file, texts: Object.freeze(texts), reason });

const LOST_MARK =
  "Lost's huge '404' (src/styles/edges/Lost.tsx, kept from the template): a mark behind the screen's words, hidden from accessibility, drawn in the foreground at a tenth of its strength (src/ui/paint.ts tint). It is not words to read, so no text tone, each measured at AA, names it; the title and message under it take tones.";

const OWN_INITIAL =
  "The person's own circle at the end of a race line (src/charts/RaceEnds.tsx, PRD-008): its initial is written on a fill of the line's own colour, so it takes the ink made for that fill (accentForeground, src/styles/tokens/fourteen.ts), which no tone for words on the page or a card names. The circle is hidden from accessibility: the chart's own words say every name.";

export const ALLOWED: readonly AllowedColour[] = Object.freeze([
  allow('src/styles/edges/Lost.tsx', LOST_MARK, 'color: tint(colours.foreground, NUMBER_ALPHA)'),
  allow('src/charts/RaceEnds.tsx', OWN_INITIAL, 'color: colours.accentForeground'),
]);
