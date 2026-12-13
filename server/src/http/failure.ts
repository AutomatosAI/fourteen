// A refusal the server answers with: an HTTP status, one of the codes in strings.ts and a plain
// message. Every non-2xx body is the one envelope { error: { code, message, requestId } }, never a
// stack or an internal detail. A wait goes in Retry-After, in seconds.

import type { Response } from 'express';

import { MESSAGES, type ErrorCode } from '../strings.js';
import { requestIdOf } from './request-id.js';

export class Failure extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly retryAfterSeconds: number | null;

  constructor(status: number, code: ErrorCode, message: string, retryAfterSeconds: number | null = null) {
    super(message);
    this.name = 'Failure';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export const unauthorized = (): Failure => new Failure(401, 'unauthorized', MESSAGES.unauthorized);
export const notFound = (): Failure => new Failure(404, 'not_found', MESSAGES.notFound);
export const notReady = (): Failure => new Failure(503, 'not_ready', MESSAGES.notReady);
/** Clerk could not be asked, or the server held back from asking: never a 401. */
export const signInUnavailable = (): Failure => new Failure(502, 'server_error', MESSAGES.signInUnavailable);
export const internalError = (): Failure => new Failure(500, 'server_error', MESSAGES.serverError);

export type Envelope = Readonly<{ error: Readonly<{ code: ErrorCode; message: string; requestId: string }> }>;

export function envelopeOf(failure: Failure, requestId: string): Envelope {
  return { error: { code: failure.code, message: failure.message, requestId } };
}

export function sendFailure(res: Response, failure: Failure): void {
  if (failure.retryAfterSeconds !== null) res.setHeader('Retry-After', String(failure.retryAfterSeconds));
  if (failure.status === 401) res.setHeader('WWW-Authenticate', 'Bearer');
  res.status(failure.status).json(envelopeOf(failure, requestIdOf(res)));
}
