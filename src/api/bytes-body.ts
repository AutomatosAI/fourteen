// A body sent as bytes, not JSON (US-209: a photo, only ever one src/photos/prepare.ts has redrawn;
// the upload audit holds it), and the Idempotency-Key a call may carry: made once for the thing
// sent and sent again on every retry, so the server stores it once. Pure.

const IDEMPOTENCY_HEADER = 'Idempotency-Key';
/** Letters, digits and '-', 1 to 128: a UUID made once per photo fits. */
const IDEMPOTENCY_KEY = /^[A-Za-z0-9-]{1,128}$/;

/** Bytes sent as they are, with their type. */
export type BytesBody = Readonly<{
  kind: 'bytes';
  bytes: Uint8Array<ArrayBuffer>;
  contentType: string;
}>;

export function isBytesBody(body: unknown): body is BytesBody {
  if (body === null || typeof body !== 'object') return false;
  const { kind, bytes, contentType } = body as Record<string, unknown>;
  return kind === 'bytes' && bytes instanceof Uint8Array && typeof contentType === 'string';
}

/** The Idempotency-Key header when the call has one; a malformed key throws before anything is sent. */
export function keyHeader(key: string | undefined): Record<string, string> {
  if (key === undefined) return {};
  if (!IDEMPOTENCY_KEY.test(key)) {
    throw new TypeError('An idempotency key is 1 to 128 letters, digits or -');
  }
  return { [IDEMPOTENCY_HEADER]: key };
}
