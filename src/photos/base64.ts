// Base64 to bytes and bytes to a data address, for a photo the redraw hands back as text
// (prepare.ts) and one read from the server to draw in memory (photo-cache.ts). Uses the runtime's
// atob and btoa (Hermes has both). Pure.

const CHUNK = 0x8000;

/** The bytes of a base64 text; a text that is not base64 throws. */
export function bytesOfText(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

/** A picture's bytes as a data address an Image draws, built in chunks to stay off the stack. */
export function dataUri(bytes: Uint8Array, type: 'image/jpeg' | 'image/png'): string {
  const parts: string[] = [];
  for (let at = 0; at < bytes.length; at += CHUNK) {
    parts.push(String.fromCharCode(...bytes.subarray(at, at + CHUNK)));
  }
  return `data:${type};base64,${btoa(parts.join(''))}`;
}

/** A JPEG's bytes as a data address an Image draws. */
export function jpegDataUri(bytes: Uint8Array): string {
  return dataUri(bytes, 'image/jpeg');
}

/** True when the bytes start as every JPEG does (FF D8 FF). */
export function looksLikeJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

const PNG_START = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** True when the bytes start as every PNG does (a move's picture may be one, src/moves). */
export function looksLikePng(bytes: Uint8Array): boolean {
  return bytes.length > PNG_START.length && PNG_START.every((byte, at) => bytes[at] === byte);
}
