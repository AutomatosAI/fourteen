// The words a person may put with a photo, checked as the server keeps them: an alt text (what the
// picture shows, for a screen reader) and a caption (the words with a photo in the group's chat).
// Each is trimmed and kept in NFC; empty or left out is no words (null). No control character, and
// no line break in an alt text. Never logged.

import { z } from 'zod';

export const ALT_MAX_CHARS = 200;
export const CAPTION_MAX_CHARS = 500;

const within = (cp: number, low: number, high: number): boolean => cp >= low && cp <= high;

/** C0 controls but tab and the line feed, DEL, C1, and the bidirectional overrides and isolates. */
const isControl = (cp: number): boolean =>
  within(cp, 0x00, 0x08) ||
  within(cp, 0x0b, 0x1f) ||
  within(cp, 0x7f, 0x9f) ||
  within(cp, 0x202a, 0x202e) ||
  within(cp, 0x2066, 0x2069);

/** A line or paragraph break. */
const isBreak = (cp: number): boolean =>
  cp === 0x0a || cp === 0x0d || cp === 0x2028 || cp === 0x2029;

function fits(value: string, max: number, oneLine: boolean): boolean {
  const points = [...value].map((char) => char.codePointAt(0) ?? 0);
  return points.length <= max && !points.some(isControl) && !(oneLine && points.some(isBreak));
}

function words(max: number, oneLine: boolean) {
  return z
    .string()
    .max(max * 4)
    .nullable()
    .optional()
    .transform((value) =>
      value === null || value === undefined ? '' : value.trim().normalize('NFC'),
    )
    .refine((value) => fits(value, max, oneLine))
    .transform((value) => (value === '' ? null : value));
}

/** An alt text: up to 200 characters on one line, or null. */
export const altSchema = words(ALT_MAX_CHARS, true);
/** A caption: up to 500 characters, line breaks allowed, or null. */
export const captionSchema = words(CAPTION_MAX_CHARS, false);
