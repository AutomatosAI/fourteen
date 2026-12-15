// What VoiceOver reads for a picture (US-209): the person's own words when they gave some, else
// whose photo it is ("Your photo", "Photo from Sam"). Pure.

import { PHOTO_COPY } from './strings';

export type Owner = Readonly<{ name: string | null; you: boolean }>;

export function photoLabel(alt: string | null | undefined, owner: Owner): string {
  const words = alt?.trim() ?? '';
  if (words !== '') return words;
  if (owner.you) return PHOTO_COPY.yours;
  return owner.name === null ? PHOTO_COPY.someone : PHOTO_COPY.from(owner.name);
}

/** The words for the picture as sent: trimmed, or null when there are none. */
export function altOf(text: string): string | null {
  const words = text.trim();
  return words === '' ? null : words;
}
