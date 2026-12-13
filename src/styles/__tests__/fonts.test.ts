// Reads every bundled TTF with a small sfnt reader (no font dependency) and holds it to the
// FONT_FACES map: a face whose PostScript name drifts from the map renders as the system font
// on iOS, and a file the map does not know is dead weight in the binary.

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  FONT_FACES,
  FONT_FAMILIES,
  RUNTIME_FAMILIES,
  RUNTIME_FONT_FILES,
  SMALL_CAPS_FACES,
  TYPE_FAMILIES,
  fontFace,
} from '../fonts';

const FONTS_DIR = path.resolve(__dirname, '../../../assets/fonts');
const SFNT_TRUETYPE = 0x00010000;
const SFNT_APPLE_TRUE = 0x74727565; // 'true'
const NAME_ID_POSTSCRIPT = 6;
const PLATFORM_MAC = 1;
const FS_SELECTION_ITALIC = 0x1;

type TableRecord = { offset: number; length: number };

function readTables(font: Buffer): Map<string, TableRecord> {
  const count = font.readUInt16BE(4);
  const tables = new Map<string, TableRecord>();
  for (let i = 0; i < count; i += 1) {
    const at = 12 + i * 16;
    const tag = font.toString('latin1', at, at + 4);
    tables.set(tag, { offset: font.readUInt32BE(at + 8), length: font.readUInt32BE(at + 12) });
  }
  return tables;
}

function decodeName(bytes: Buffer, platformId: number): string {
  if (platformId === PLATFORM_MAC) return bytes.toString('latin1');
  return bytes.swap16().toString('utf16le'); // Unicode and Windows names are UTF-16BE
}

function postscriptNames(font: Buffer, name: TableRecord): string[] {
  const count = font.readUInt16BE(name.offset + 2);
  const strings = name.offset + font.readUInt16BE(name.offset + 4);
  const names: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const at = name.offset + 6 + i * 12;
    if (font.readUInt16BE(at + 6) !== NAME_ID_POSTSCRIPT) continue;
    const start = strings + font.readUInt16BE(at + 10);
    const bytes = Buffer.from(font.subarray(start, start + font.readUInt16BE(at + 8)));
    names.push(decodeName(bytes, font.readUInt16BE(at)));
  }
  return names;
}

type SfntInfo = {
  magic: number;
  postscriptNames: string[];
  weightClass: number;
  italic: boolean;
};

function readSfnt(file: string): SfntInfo {
  const font = readFileSync(path.join(FONTS_DIR, file));
  const tables = readTables(font);
  const name = tables.get('name');
  const os2 = tables.get('OS/2');
  if (!name || !os2) throw new Error(`${file} has no name or OS/2 table`);
  return {
    magic: font.readUInt32BE(0),
    postscriptNames: postscriptNames(font, name),
    weightClass: font.readUInt16BE(os2.offset + 4),
    italic: (font.readUInt16BE(os2.offset + 62) & FS_SELECTION_ITALIC) !== 0,
  };
}

const familyDirs = readdirSync(FONTS_DIR, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();
const ttfFiles = familyDirs
  .flatMap((dir) => readdirSync(path.join(FONTS_DIR, dir)).map((file) => `${dir}/${file}`))
  .filter((file) => file.endsWith('.ttf'))
  .sort();
const faces = [...FONT_FACES.values()];

describe('bundled TTFs (US-002d, K6)', () => {
  it.each(faces.map((face) => [face.file, face] as const))('%s is a valid sfnt', (file, face) => {
    const info = readSfnt(file);
    expect([SFNT_TRUETYPE, SFNT_APPLE_TRUE]).toContain(info.magic);
    expect(info.postscriptNames.length).toBeGreaterThan(0);
    expect(new Set(info.postscriptNames)).toEqual(new Set([face.postscriptName]));
    expect(info.weightClass).toBe(face.weight);
    expect(info.italic).toBe(face.style === 'italic');
  });

  it('every PostScript name is unique', () => {
    const names = faces.map((face) => face.postscriptName);
    expect(new Set(names).size).toBe(names.length);
  });

  it('every map entry has a file and every file a map entry', () => {
    expect(faces.map((face) => face.file).sort()).toEqual(ttfFiles);
  });

  it('every family directory carries its licence', () => {
    const withoutLicence = familyDirs.filter(
      (dir) => !readdirSync(path.join(FONTS_DIR, dir)).some((file) => /^(LICENSE|OFL)/.test(file)),
    );
    expect(withoutLicence).toEqual([]);
  });

  it('SOURCES.md records every bundled file', () => {
    const sources = readFileSync(path.join(FONTS_DIR, 'SOURCES.md'), 'utf8');
    const files = familyDirs.flatMap((dir) => readdirSync(path.join(FONTS_DIR, dir)));
    expect(files.filter((file) => !sources.includes(`\`${file}\``))).toEqual([]);
  });
});

describe('FONT_FACES', () => {
  it('bundles the six families', () => {
    expect(new Set(faces.map((face) => face.family))).toEqual(
      new Set(Object.values(FONT_FAMILIES)),
    );
    expect(Object.keys(FONT_FAMILIES)).toHaveLength(6);
    expect(familyDirs).toHaveLength(6);
  });

  it("bundles a face for every weight Studio's pinned scale and Fourteen's scale use", () => {
    expect(fontFace(TYPE_FAMILIES.serif, 500)?.postscriptName).toBe('Newsreader16pt16pt-Medium');
    expect(fontFace(TYPE_FAMILIES.sans, 400)?.postscriptName).toBe('Geist-Regular');
    expect(fontFace(TYPE_FAMILIES.mono, 600)?.postscriptName).toBe('GeistMono-SemiBold');
    expect(fontFace(TYPE_FAMILIES.headingSans, 800)?.file).toBe(
      'inter-tight/InterTight-ExtraBold.ttf',
    );
    expect(fontFace(TYPE_FAMILIES.textSans, 400)?.file).toBe('inter/Inter-Regular.ttf');
    expect(fontFace(TYPE_FAMILIES.textSans, 500)?.file).toBe('inter/Inter-Medium.ttf');
    expect(fontFace(TYPE_FAMILIES.textSans, 600)?.file).toBe('inter/Inter-SemiBold.ttf');
    expect(fontFace(TYPE_FAMILIES.labelMono, 600)?.file).toBe(
      'jetbrains-mono/JetBrainsMono-SemiBold.ttf',
    );
  });

  it('answers undefined for a face that is not bundled', () => {
    expect(fontFace(FONT_FAMILIES.newsreader, 600, 'italic')).toBeUndefined();
    expect(fontFace(FONT_FAMILIES.interTight, 400)).toBeUndefined();
    expect(fontFace(FONT_FAMILIES.jetbrainsMono, 400)).toBeUndefined();
  });

  it('names each file after its PostScript name, so one fontFamily works on iOS and Android', () => {
    const mismatched = faces.filter(
      (face) => path.basename(face.file, '.ttf') !== face.postscriptName,
    );
    expect(mismatched).toEqual([]);
  });

  it('embeds every face: none is loaded at run time', () => {
    expect([...RUNTIME_FAMILIES]).toEqual([]);
    expect(RUNTIME_FONT_FILES).toEqual([]);
    expect(faces.every((face) => face.load === 'embedded')).toBe(true);
  });
});

/** The design's three families: each file's sha256 as SOURCES.md records it. */
const DESIGN_FILES = {
  'inter/Inter-Regular.ttf': '1b08e7fc267a5c7e1d614100f604b83e7e8a0be241f0f288faa2b3ac93a683ba',
  'inter/Inter-Medium.ttf': '8c883f63b2c4157d997319f2c8bc6995ed4357ef371940d31ca159004a4aae63',
  'inter/Inter-SemiBold.ttf': 'e7a1aaf7eda9f2fad4131725fa556265ec75ca7b2d756260173a040363e8d4f7',
  'inter/OFL.txt': '5b9321a4298cfeb6b34354164a1c3afc3db114569984c502b9b35d988fd58c57',
  'inter-tight/InterTight-ExtraBold.ttf':
    'a6906a10c53fe29b0d05a73ce2404f3dfdd6b87cda063daf7e628c5ea207a805',
  'inter-tight/OFL.txt': '50240ab035cf1b6b3307940235481d515c4b6de3ab1fa843dbe59e7892cb9d58',
  'jetbrains-mono/JetBrainsMono-SemiBold.ttf':
    '1b3bfa1ed5665a4ce3f9feb68d2d4e40e70bf8b4b7d9a3edd418f321b4e166a0',
  'jetbrains-mono/OFL.txt': '30f0c136e3c88e422d0791acd97238870f9054a9729bc34cf2ff0d4ed8cac4ad',
} as const;

const sha256 = (file: string) =>
  createHash('sha256')
    .update(readFileSync(path.join(FONTS_DIR, file)))
    .digest('hex');

describe("the design's faces: Inter Tight, Inter and JetBrains Mono", () => {
  const sources = readFileSync(path.join(FONTS_DIR, 'SOURCES.md'), 'utf8');

  it('holds every file to its sha256, recorded in SOURCES.md', () => {
    for (const [file, hash] of Object.entries(DESIGN_FILES)) {
      expect({ file, hash: sha256(file) }).toEqual({ file, hash });
      expect({ file, recorded: sources.includes(hash) }).toEqual({ file, recorded: true });
    }
  });

  it("records Google Fonts' static instances, the licences' commit and JetBrains' release commit", () => {
    expect(sources).toMatch(/^The six families/m);
    expect(sources).toContain('$GS/inter/v21/');
    expect(sources).toContain('$GS/intertight/v9/');
    expect(sources).toContain('97b86ff6f36da243cc5de16185f9e82eebec2970');
    expect(sources).toContain('cd5227bd1f61dff3bbd6c814ceaf7ffd95e947d9');
  });

  it('carries each family’s OFL beside its fonts', () => {
    for (const dir of ['inter', 'inter-tight', 'jetbrains-mono']) {
      expect(readdirSync(path.join(FONTS_DIR, dir))).toContain('OFL.txt');
      expect(readFileSync(path.join(FONTS_DIR, dir, 'OFL.txt'), 'utf8')).toContain(
        'SIL Open Font License, Version 1.1',
      );
    }
  });
});

/** The OpenType feature tags a TTF's GSUB lists (its FeatureList), none when it has no GSUB. */
function gsubFeatures(file: string): Set<string> {
  const font = readFileSync(path.join(FONTS_DIR, file));
  const gsub = readTables(font).get('GSUB');
  if (!gsub) return new Set();
  const list = gsub.offset + font.readUInt16BE(gsub.offset + 6);
  const count = font.readUInt16BE(list);
  const tags = Array.from({ length: count }, (_, i) =>
    font.toString('latin1', list + 2 + i * 6, list + 6 + i * 6),
  );
  return new Set(tags);
}

describe('small capitals', () => {
  it('lists exactly the faces whose TTF carries smcp: none of the bundled ones', () => {
    const drawn = faces
      .filter((item) => gsubFeatures(item.file).has('smcp'))
      .map((item) => item.postscriptName);
    expect(drawn).toEqual([...SMALL_CAPS_FACES]);
    expect(gsubFeatures('geist/Geist-Regular.ttf').has('liga')).toBe(true);
  });
});
