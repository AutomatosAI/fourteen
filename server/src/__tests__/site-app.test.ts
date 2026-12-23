// The website shows the app as it is now (PRD-009 US-911): its two phone screens in every look, by
// night and by day, drawn at the size the page's phones are made for.

import { describe, expect, it } from 'vitest';

import { siteFiles } from '../routes/site.js';

const files = siteFiles('https://fourteen.test');
const fileAt = (path: string): Buffer => files.find((file) => file.path === path)?.body ?? Buffer.alloc(0);
const textOf = (path: string): string => fileAt(path).toString('utf8');

const LOOKS = ['night', 'green', 'late', 'classic'];
const TONES = ['night', 'day'];
const SCREENS = ['today', 'group'];
/** 402 x 874 points, twice: the shape `.screen` holds (css/phone.css). */
const SIZE = { width: 804, height: 1748 };

/** The canvas of an extended WebP, the kind a browser's canvas writes: 24 bits each, one less than the size. */
function sizeOf(webp: Buffer): { width: number; height: number } | null {
  if (webp.toString('latin1', 8, 16) !== 'WEBPVP8X') return null;
  return { width: webp.readUIntLE(24, 3) + 1, height: webp.readUIntLE(27, 3) + 1 };
}

describe("the page's phones", () => {
  it('has Today and the group chat for every look by night and by day, each the size of a phone', () => {
    const styles = textOf('/css/phone.css');
    for (const screen of SCREENS) {
      for (const look of LOOKS) {
        for (const tone of TONES) {
          const name = `${screen}-${look}-${tone}.webp`;
          expect([name, sizeOf(fileAt(`/img/app/${name}`))]).toEqual([name, SIZE]);
          expect(styles).toContain(`[data-look=${look}][data-light=${tone}] .${screen}{background-image:url(../img/app/${name})}`);
        }
      }
    }
  });
});
