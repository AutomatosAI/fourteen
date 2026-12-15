// The one API client (PRD-001 §4.4, D-ONE-CLIENT): every screen's HTTP goes through it, to Fourteen's
// own server only. It fills the route's path parameters, sends the bearer (auth-headers.ts),
// JSON-encodes plain bodies and passes FormData through untouched (multipart) and a photo's bytes
// as they are with their type (and an Idempotency-Key when the call names one), maps every failure
// to the taxonomy (errors.ts) and parses every JSON response with the caller's zod schema: without
// a schema the body is discarded, so no unparsed data ever leaves the client. binary() is the one
// exception, for a body that is not JSON: it hands back the bytes and the response's headers, for
// the caller to check. The template's file() and headersFor() went with its transfer module (the
// app fetches no files), and its Accept-Language header with its language setting (Fourteen has
// none). Every body is read under a cap (config.ts): a JSON body or a binary one over its cap is an
// invalid_response, read no further, and an error body over its cap gives no detail, so the status
// alone names the kind. A redirect is never followed: it is an error of its status's kind that
// keeps where it pointed, and a 429 is a limit that keeps when it lifts (its Retry-After, against
// the injected clock). A 401 gets one retry with a fresh token before it ends the session, and ends
// only the session the call was made in (reauth.ts). A 403 consent_required (the person has not
// agreed to the current wording) is told to onConsentRequired, from any call, so the onboarding
// gate reads the person again and shows the consent step; the call still rejects with it. The transport is injected; the real one
// (transport.ts, expo/fetch) is wired by the app shell, never by tests.

import type { z } from 'zod';

import { buildAuthHeaders, resolveToken, type TokenGetter } from './auth-headers';
import { BodyTooLargeError } from './body';
import {
  BINARY_MAX_BYTES,
  ERROR_BODY_MAX_BYTES,
  JSON_MAX_BYTES,
  REQUEST_TIMEOUT_MS,
  STREAM_CONNECT_TIMEOUT_MS,
  STREAM_IDLE_TIMEOUT_MS,
  STREAM_MAX_DURATION_MS,
} from './config';
import { callFailure, startDeadline, type Deadline } from './deadline';
import { ApiError, errorFromResponse } from './errors';
import { parseJson } from './json';
import { freshTokenOnce, withReauth, type Reauth } from './reauth';
import type { Route } from './routes';
import { isServerOrigin } from '../lib/host-text';
import type { Server } from './server';
import { opened } from './opened-stream';
import { streamLimits } from './stream-limits';
import type {
  StreamingResponse,
  Transport,
  TransportRequest,
  TransportResponse,
} from './transport-types';
import { buildUrl, type PathParams, type QueryParams } from './url';
import { isBytesBody, keyHeader } from './bytes-body';

export type { BytesBody } from './bytes-body';

const CONTENT_TYPE_HEADER = 'Content-Type';
const LOCATION_HEADER = 'location';
const RETRY_AFTER_HEADER = 'retry-after';
const JSON_CONTENT_TYPE = 'application/json';
const FORBIDDEN = 403;
const CONSENT_REQUIRED = 'consent_required';

export type ApiClientOptions = {
  readonly server: Server;
  /** The active sign-in provider's token (null when signed out). */
  readonly getToken: TokenGetter;
  /**
   * A fresh token from the provider, past its cache (Clerk's getToken({ skipCache: true })), for
   * the one retry after a 401 (reauth.ts). Not given: no retry, a 401 ends the session at once.
   */
  readonly getFreshToken?: TokenGetter;
  /**
   * true while the session this client was made for is the current one (always, when not given):
   * a 401 on a call from an earlier session neither ends the newer one nor is retried.
   */
  readonly isCurrent?: () => boolean;
  readonly transport: Transport;
  /**
   * Called when a 401 ends the session (after the one retry), with its ApiError, once per token:
   * concurrent 401s on the same token call it once.
   */
  readonly onAuthExpired?: (error?: ApiError) => void;
  /** Called when any call answers 403 consent_required: the person goes back through the gate. */
  readonly onConsentRequired?: () => void;
  readonly timeoutMs?: number;
  readonly connectTimeoutMs?: number;
  /** The clock a limit's lift is read against (epoch ms); the phone's own when not given. */
  readonly now?: () => number;
  /** No byte for this long ends an opened stream (STREAM_IDLE_TIMEOUT_MS when not given). */
  readonly streamIdleTimeoutMs?: number;
  /** Open for this long ends an opened stream (STREAM_MAX_DURATION_MS when not given). */
  readonly streamMaxDurationMs?: number;
};

export type CallOptions = {
  readonly params?: PathParams;
  readonly query?: QueryParams;
  /** A plain value is sent as JSON; FormData is sent as is (multipart); a BytesBody as its bytes. */
  readonly body?: unknown;
  /** Sent as Idempotency-Key: letters, digits and '-', 1 to 128 (a UUID made once per photo). */
  readonly idempotencyKey?: string;
  readonly signal?: AbortSignal;
};

export type ParsedCallOptions<S extends z.ZodTypeAny> = CallOptions & { readonly schema: S };

export type StreamCallOptions = CallOptions & {
  /**
   * The status must arrive within this long; the client's own when not given. A body read as it
   * arrives has no deadline after it; one read whole (bytes()) stays under it until it is in.
   */
  readonly connectTimeoutMs?: number;
  /** No byte for this long ends the opened stream; the client's own when not given. */
  readonly idleTimeoutMs?: number;
  /** Open for this long in all ends the opened stream; the client's own when not given. */
  readonly maxDurationMs?: number;
};

export type BinaryCallOptions = CallOptions & {
  /** The whole call, status and body, gives up after this long; the client's own when not given. */
  readonly timeoutMs?: number;
  /** A body larger than this is an invalid_response, read no further (BINARY_MAX_BYTES if not given). */
  readonly maxBytes?: number;
};

/** A body that is not JSON, read whole, and the response's headers. */
export type BinaryBody = {
  readonly bytes: Uint8Array;
  /** A response header by name (any case); null when the response has none. */
  readonly header: (name: string) => string | null;
};

export interface ApiClient {
  readonly server: Server;
  /** A JSON call: the response is parsed with `schema` (an invalid_response when it does not fit). */
  request<S extends z.ZodTypeAny>(
    route: Route,
    options: ParsedCallOptions<S>,
  ): Promise<z.output<S>>;
  /** A call whose response body is not needed: it resolves once the server answers OK. */
  request(route: Route, options?: CallOptions): Promise<void>;
  /** Opens a streaming body, read as it arrives or whole; a non-OK status throws first. */
  stream(route: Route, options?: StreamCallOptions): Promise<StreamingResponse>;
  /** A body read whole as bytes, with its headers; a non-OK status throws first. */
  binary(route: Route, options?: BinaryCallOptions): Promise<BinaryBody>;
}

type Context = {
  readonly server: Server;
  readonly reauth: Reauth;
  readonly transport: Transport;
  readonly timeoutMs: number;
  readonly connectTimeoutMs: number;
  readonly streamIdleTimeoutMs: number;
  readonly streamMaxDurationMs: number;
  readonly now: () => number;
  readonly onConsentRequired: () => void;
};

type Prepared = {
  readonly request: Omit<TransportRequest, 'signal'>;
};

type AnyCallOptions = CallOptions & { readonly schema?: z.ZodTypeAny };

function isOk(status: number): boolean {
  return status >= 200 && status < 300;
}

/** onAuthExpired once per token: a later token (signed in again) can expire again. */
function expiryLatch(
  onAuthExpired?: (error?: ApiError) => void,
): (token: string | null, error: ApiError) => void {
  let lastExpired: string | null | undefined;
  return (token, error) => {
    if (token === lastExpired) return;
    lastExpired = token;
    onAuthExpired?.(error);
  };
}

type Encoded = {
  body?: string | FormData | Uint8Array<ArrayBuffer>;
  headers: Record<string, string>;
};

function encodeBody(body: unknown): Encoded {
  if (body === undefined) return { headers: {} };
  if (typeof FormData !== 'undefined' && body instanceof FormData) return { body, headers: {} };
  if (isBytesBody(body)) {
    return { body: body.bytes, headers: { [CONTENT_TYPE_HEADER]: body.contentType } };
  }
  return { body: JSON.stringify(body), headers: { [CONTENT_TYPE_HEADER]: JSON_CONTENT_TYPE } };
}

/** URL, body and headers; a bad path parameter throws here, before anything is sent. */
async function prepare(
  ctx: Context,
  getToken: TokenGetter,
  route: Route,
  call: CallOptions,
): Promise<Prepared> {
  const url = buildUrl(ctx.server.apiUrl, route.path, call.params, call.query);
  const encoded = encodeBody(call.body);
  const headers = {
    ...encoded.headers,
    ...keyHeader(call.idempotencyKey),
    ...buildAuthHeaders(await resolveToken(getToken)),
  };
  const body = encoded.body === undefined ? {} : { body: encoded.body };
  return { request: { url, method: route.method, headers, ...body } };
}

function decoded(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

async function errorBody(response: TransportResponse): Promise<string> {
  try {
    return decoded(await response.bytes(ERROR_BODY_MAX_BYTES));
  } catch {
    // unreadable, or over its cap (read no further): no detail; the status alone still maps
    return '';
  }
}

async function checked<R extends TransportResponse>(ctx: Context, response: R): Promise<R> {
  if (isOk(response.status)) return response;
  // a redirect is an answer like any other refusal: never followed (transport.ts), only reported;
  // a limit keeps when it lifts, read against the client's clock as the answer came
  const limit = { retryAfter: response.header(RETRY_AFTER_HEADER), now: ctx.now() };
  const error = errorFromResponse(
    response.status,
    await errorBody(response),
    response.header(LOCATION_HEADER),
    limit,
  );
  if (error.status === FORBIDDEN && error.code === CONSENT_REQUIRED) ctx.onConsentRequired();
  throw error;
}

function failure(error: unknown, deadline: Deadline, call: CallOptions, timeoutMs: number) {
  return callFailure(error, deadline, call.signal, timeoutMs);
}

function issueSummary(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.code}`)
    .join('; ');
}

/** Paths and codes only in the cause: the values may be user content and stay out of the logs. */
function parsedBody(schema: z.ZodTypeAny, text: string): unknown {
  const json = parseJson(text);
  if (!json) throw new ApiError('invalid_response', { cause: new Error('the body is not JSON') });
  const result = schema.safeParse(json.value);
  if (!result.success) {
    throw new ApiError('invalid_response', { cause: new Error(issueSummary(result.error)) });
  }
  return result.data;
}

async function send(
  ctx: Context,
  getToken: TokenGetter,
  route: Route,
  call: AnyCallOptions,
): Promise<unknown> {
  const { request } = await prepare(ctx, getToken, route, call);
  const deadline = startDeadline(ctx.timeoutMs, call.signal);
  try {
    const sent = await ctx.transport.request({ ...request, signal: deadline.signal });
    const text = decoded(await capped(await checked(ctx, sent), JSON_MAX_BYTES));
    return call.schema ? parsedBody(call.schema, text) : undefined;
  } catch (error) {
    throw failure(error, deadline, call, ctx.timeoutMs);
  } finally {
    deadline.dispose();
  }
}

/** The body under its cap; past it, an invalid_response (the server sent more than it may). */
async function capped(response: TransportResponse, maxBytes: number): Promise<Uint8Array> {
  try {
    return await response.bytes(maxBytes);
  } catch (error) {
    if (error instanceof BodyTooLargeError)
      throw new ApiError('invalid_response', { cause: error });
    throw error;
  }
}

async function fetchBinary(
  ctx: Context,
  getToken: TokenGetter,
  route: Route,
  call: BinaryCallOptions,
): Promise<BinaryBody> {
  const { request } = await prepare(ctx, getToken, route, call);
  const timeoutMs = call.timeoutMs ?? ctx.timeoutMs;
  const deadline = startDeadline(timeoutMs, call.signal);
  try {
    const sent = await ctx.transport.binary({ ...request, signal: deadline.signal });
    const response = await checked(ctx, sent);
    const bytes = await capped(response, call.maxBytes ?? BINARY_MAX_BYTES);
    return Object.freeze({ bytes, header: (name: string) => response.header(name) });
  } catch (error) {
    throw failure(error, deadline, call, timeoutMs);
  } finally {
    deadline.dispose();
  }
}

async function open(
  ctx: Context,
  getToken: TokenGetter,
  route: Route,
  call: StreamCallOptions,
): Promise<StreamingResponse> {
  const { request } = await prepare(ctx, getToken, route, call);
  const connectTimeoutMs = call.connectTimeoutMs ?? ctx.connectTimeoutMs;
  const deadline = startDeadline(connectTimeoutMs, call.signal);
  try {
    const response = await ctx.transport.stream({ ...request, signal: deadline.signal });
    const idle = call.idleTimeoutMs ?? ctx.streamIdleTimeoutMs;
    const limits = streamLimits(idle, call.maxDurationMs ?? ctx.streamMaxDurationMs);
    return opened(await checked(ctx, response), { deadline, ms: connectTimeoutMs, limits });
  } catch (error) {
    deadline.dispose();
    throw failure(error, deadline, call, connectTimeoutMs);
  }
}

/** The token calls, the session check and the one expiry report a client signs with. */
function reauthOf(options: ApiClientOptions): Reauth {
  const { getFreshToken } = options;
  return Object.freeze({
    getToken: options.getToken,
    fresh: getFreshToken ? freshTokenOnce(getFreshToken) : undefined,
    isCurrent: options.isCurrent ?? (() => true),
    expired: expiryLatch(options.onAuthExpired),
  });
}

/** True in a development build only (Metro sets it); a release build and a test run are not one. */
const BUILD = Object.freeze({ development: typeof __DEV__ !== 'undefined' && __DEV__ });

const SECURE_PREFIX = 'https://';

/**
 * May the client be made over this address? A plain https origin; plain http only in a development
 * build, and there only to this machine or a local network (host-text.ts isServerOrigin), as
 * src/lib/env.ts reads EXPO_PUBLIC_SERVER_URL. The template also allowed http to a home network in
 * any build, for a paired self-hosted server; Fourteen has one server and no pairing.
 */
function clientOrigin(apiUrl: string): boolean {
  return isServerOrigin(apiUrl, BUILD) && (BUILD.development || apiUrl.startsWith(SECURE_PREFIX));
}

/**
 * The one client, over `options.server`. Its address must pass clientOrigin: every request and the
 * bearer start from it, so one built by hand, outside hostedServerFrom, is refused here too, with a
 * TypeError before anything is sent.
 */
export function createApiClient(options: ApiClientOptions): ApiClient {
  if (!clientOrigin(options.server.apiUrl)) {
    throw new TypeError(
      'The API client needs a plain https origin (http only in a development build, to this machine or a local network)',
    );
  }
  const ctx: Context = {
    server: options.server,
    reauth: reauthOf(options),
    transport: options.transport,
    timeoutMs: options.timeoutMs ?? REQUEST_TIMEOUT_MS,
    connectTimeoutMs: options.connectTimeoutMs ?? STREAM_CONNECT_TIMEOUT_MS,
    streamIdleTimeoutMs: options.streamIdleTimeoutMs ?? STREAM_IDLE_TIMEOUT_MS,
    streamMaxDurationMs: options.streamMaxDurationMs ?? STREAM_MAX_DURATION_MS,
    now: options.now ?? Date.now,
    onConsentRequired: options.onConsentRequired ?? (() => undefined),
  };
  const signedIn = <T>(attempt: (getToken: TokenGetter) => Promise<T>) =>
    withReauth(ctx.reauth, attempt);
  return Object.freeze({
    server: ctx.server,
    request: ((route: Route, call: AnyCallOptions = {}) =>
      signedIn((token) => send(ctx, token, route, call))) as ApiClient['request'],
    stream: (route: Route, call: StreamCallOptions = {}) =>
      signedIn((token) => open(ctx, token, route, call)),
    binary: (route: Route, call: BinaryCallOptions = {}) =>
      signedIn((token) => fetchBinary(ctx, token, route, call)),
  });
}
