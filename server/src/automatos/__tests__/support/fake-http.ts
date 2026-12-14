// The fake fetch's shapes, shared by fake-core.ts and fake-world.ts.

export type RecordedCall = Readonly<{
  url: string;
  method: string;
  headers: Readonly<Record<string, string>>;
  body: unknown;
  redirect: RequestInit['redirect'];
}>;

/** What the fake does with a call: a Response, or a thrown error (as fetch rejects). */
export type Responder = (call: RecordedCall, signal: AbortSignal | undefined) => Promise<Response>;

export const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
