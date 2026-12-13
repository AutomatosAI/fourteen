// The six font families the app uses. Studio's three (Geist, Geist Mono and Newsreader) stay
// because Studio's type scale stays pinned beside the app's own (type.ts STUDIO_TYPE, the app
// standard's rule 2.3); Fourteen's scale (fourteen-type.ts) draws with Inter Tight (headings),
// Inter (reading text) and JetBrains Mono (labels), the design's three faces. Each face is a static
// TTF in assets/fonts/<family>/, embedded natively by the expo-font config plugin (app.json lists
// every file), so no font is fetched or loaded at runtime. Each file is named after its PostScript
// name: iOS finds an embedded font by PostScript name and Android by file name, so `fontFamily:
// face.postscriptName` selects the same face on both. All six are under the SIL Open Font License
// 1.1. assets/fonts/SOURCES.md records where each file came from; __tests__/fonts.test.ts reads
// every TTF against this map.

export const FONT_FAMILIES = {
  geist: 'Geist',
  geistMono: 'Geist Mono',
  newsreader: 'Newsreader',
  interTight: 'Inter Tight',
  inter: 'Inter',
  jetbrainsMono: 'JetBrains Mono',
} as const;

export type FontFamily = (typeof FONT_FAMILIES)[keyof typeof FONT_FAMILIES];
export type FontWeight = 400 | 500 | 600 | 700 | 800;
export type FontStyle = 'normal' | 'italic';
/** 'embedded': in the native build (app.json); 'runtime': bundled by Metro, loaded by loadAsync. */
export type FontLoad = 'embedded' | 'runtime';

/** The families Studio's type scale uses (handoff tokens/typography.css --font-*). */
export const TYPE_FAMILIES = {
  serif: FONT_FAMILIES.newsreader,
  sans: FONT_FAMILIES.geist,
  mono: FONT_FAMILIES.geistMono,
  /** Fourteen's headings, display words and figures (fourteen-type.ts). */
  headingSans: FONT_FAMILIES.interTight,
  /** Fourteen's reading text. */
  textSans: FONT_FAMILIES.inter,
  /** Fourteen's labels: dates, eyebrows, the AI caption. */
  labelMono: FONT_FAMILIES.jetbrainsMono,
} as const satisfies Record<string, FontFamily>;

export type FontFace = {
  readonly family: FontFamily;
  readonly weight: FontWeight;
  readonly style: FontStyle;
  /** nameID 6 of the TTF: the fontFamily value React Native needs for this face */
  readonly postscriptName: string;
  /** path under assets/fonts/ */
  readonly file: string;
  readonly load: FontLoad;
};

export type FontFaceKey = `${FontFamily}|${FontWeight}|${FontStyle}`;

export function fontFaceKey(
  family: FontFamily,
  weight: FontWeight,
  style: FontStyle = 'normal',
): FontFaceKey {
  return `${family}|${weight}|${style}`;
}

function face(
  family: FontFamily,
  weight: FontWeight,
  style: FontStyle,
  dir: string,
  postscriptName: string,
  load: FontLoad = 'embedded',
): FontFace {
  return { family, weight, style, postscriptName, file: `${dir}/${postscriptName}.ttf`, load };
}

const F = FONT_FAMILIES;

const FACE_LIST: readonly FontFace[] = [
  face(F.geist, 400, 'normal', 'geist', 'Geist-Regular'),
  face(F.geist, 500, 'normal', 'geist', 'Geist-Medium'),
  face(F.geist, 600, 'normal', 'geist', 'Geist-SemiBold'),
  face(F.geistMono, 400, 'normal', 'geist-mono', 'GeistMono-Regular'),
  face(F.geistMono, 500, 'normal', 'geist-mono', 'GeistMono-Medium'),
  face(F.geistMono, 600, 'normal', 'geist-mono', 'GeistMono-SemiBold'),
  face(F.newsreader, 400, 'normal', 'newsreader', 'Newsreader16pt16pt-Regular'),
  face(F.newsreader, 500, 'normal', 'newsreader', 'Newsreader16pt16pt-Medium'),
  face(F.newsreader, 600, 'normal', 'newsreader', 'Newsreader16pt16pt-SemiBold'),
  face(F.newsreader, 400, 'italic', 'newsreader', 'Newsreader16pt16pt-Italic'),
  face(F.newsreader, 500, 'italic', 'newsreader', 'Newsreader16pt16pt-MediumItalic'),
  face(F.interTight, 800, 'normal', 'inter-tight', 'InterTight-ExtraBold'),
  face(F.inter, 400, 'normal', 'inter', 'Inter-Regular'),
  face(F.inter, 500, 'normal', 'inter', 'Inter-Medium'),
  face(F.inter, 600, 'normal', 'inter', 'Inter-SemiBold'),
  face(F.jetbrainsMono, 600, 'normal', 'jetbrains-mono', 'JetBrainsMono-SemiBold'),
];

/** Every bundled face (embedded or loaded at runtime), keyed by family, weight and style. */
export const FONT_FACES: ReadonlyMap<FontFaceKey, FontFace> = new Map(
  FACE_LIST.map((item) => [fontFaceKey(item.family, item.weight, item.style), item]),
);

/** The bundled face for a family, weight and style, or undefined when none is bundled. */
export function fontFace(
  family: FontFamily,
  weight: FontWeight,
  style: FontStyle = 'normal',
): FontFace | undefined {
  return FONT_FACES.get(fontFaceKey(family, weight, style));
}

/** The families loaded at runtime (load: 'runtime'), not embedded in the native build. */
export const RUNTIME_FAMILIES: ReadonlySet<FontFamily> = new Set(
  FACE_LIST.filter((item) => item.load === 'runtime').map((item) => item.family),
);

/** The files under assets/fonts/ of the faces loaded at runtime: app.json does not list them. */
export const RUNTIME_FONT_FILES: readonly string[] = Object.freeze(
  FACE_LIST.filter((item) => item.load === 'runtime').map((item) => item.file),
);

/**
 * The faces whose TTF carries the OpenType small-caps feature (smcp), so `fontVariant:
 * ['small-caps']` draws small capitals with them: none of the bundled faces does.
 * __tests__/fonts.test.ts reads every file's GSUB features against this set.
 */
export const SMALL_CAPS_FACES: ReadonlySet<string> = new Set<string>();
