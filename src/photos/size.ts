// The size a photo is sent at (US-209): its long side at most 1,600 px, its shape kept. A photo
// already that small is still drawn afresh (prepare.ts): the redraw, not the resize, is what drops
// every bit of metadata, its place above all. Pure.

/** The long side a photo is sent at, at most. */
export const LONG_SIDE_MOST = 1_600;
/** JPEG quality of the redraw: small enough to send, close enough to the original to look right. */
export const JPEG_QUALITY = 0.8;

export type Size = Readonly<{ width: number; height: number }>;

/** The resize the redraw makes, or null when the photo fits as it is (it is redrawn all the same). */
export function resizeFor(size: Size): Readonly<{ width: number } | { height: number }> | null {
  const long = Math.max(size.width, size.height);
  if (!(long > LONG_SIDE_MOST)) return null;
  return size.width >= size.height ? { width: LONG_SIDE_MOST } : { height: LONG_SIDE_MOST };
}

/** How tall a photo draws at a width, from its shape; square when the shape is unknown. */
export function heightAt(width: number, size: Size): number {
  if (size.width <= 0 || size.height <= 0) return width;
  return Math.round((width * size.height) / size.width);
}
