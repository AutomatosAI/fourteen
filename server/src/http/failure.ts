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
/** A request body that does not match its route's schema. The message never repeats it. */
export const invalidRequest = (): Failure => new Failure(400, 'invalid_request', MESSAGES.badBody);
/** A workout, a recipe, a week's dinners or a programme over its size: the same code, in words the person can act on. */
export const contentTooLong = (): Failure => new Failure(400, 'invalid_request', MESSAGES.contentTooLong);
export const consentRequired = (): Failure => new Failure(403, 'consent_required', MESSAGES.consentRequired);
export const consentVersionStale = (): Failure => new Failure(409, 'consent_version_stale', MESSAGES.consentStale);
export const ownerOnly = (): Failure => new Failure(403, 'owner_only', MESSAGES.ownerOnly);
export const noGroup = (): Failure => new Failure(404, 'no_group', MESSAGES.noGroup);
export const inviteNotFound = (): Failure => new Failure(404, 'invite_not_found', MESSAGES.inviteNotFound);
export const nameRequired = (): Failure => new Failure(409, 'name_required', MESSAGES.nameRequired);
export const alreadyInGroup = (): Failure => new Failure(409, 'already_in_group', MESSAGES.alreadyInGroup);
export const groupFull = (): Failure => new Failure(409, 'group_full', MESSAGES.groupFull);
/** A person in several groups wrote without naming which one the write is for. */
export const groupNeeded = (): Failure => new Failure(400, 'group_needed', MESSAGES.groupNeeded);
/** A sixth group for a person, started or joined. */
export const tooManyGroups = (): Failure => new Failure(409, 'too_many_groups', MESSAGES.tooManyGroups);
/** A day not open to answers: closed (after noon the next day) or not yet begun. */
export const dayClosed = (): Failure => new Failure(409, 'day_closed', MESSAGES.dayClosed);
/** A day outside the season, or before the person joined the group. */
export const notInSeason = (): Failure => new Failure(409, 'not_in_season', MESSAGES.notInSeason);
export const notDoingDry = (): Failure => new Failure(409, 'not_doing_dry', MESSAGES.notDoingDry);
/** A check-in that ends later than the server's clock allows: a check-in is a finished session. */
export const sessionNotFinished = (): Failure => new Failure(409, 'session_not_finished', MESSAGES.sessionNotFinished);
export const nameTaken = (): Failure => new Failure(409, 'name_taken', MESSAGES.nameTaken);
/** Another of the person's turns (a coach answering) is still running. */
export const turnInProgress = (): Failure => new Failure(409, 'turn_in_progress', MESSAGES.turnInProgress);
export const forgetInProgress = (): Failure => new Failure(409, 'forget_in_progress', MESSAGES.forgetInProgress);
/** The person's turns a day are used up (FR-17); `seconds` until one is free again. */
export const turnLimitReached = (seconds: number): Failure =>
  new Failure(429, 'limit_reached', MESSAGES.turnLimit, seconds);
/** Automatos is down, slow or refused a call for a coach, the room or the memories. */
export const coachesUnavailable = (): Failure => new Failure(502, 'automatos_unavailable', MESSAGES.coachesUnavailable);
/** Automatos says the product is over its own limit: try after `seconds`. */
export const automatosBusy = (seconds: number): Failure => new Failure(503, 'automatos_busy', MESSAGES.automatosBusy, seconds);
/** Automatos did not take a call the server made for the person; what the server keeps is kept. */
export const automatosUnavailable = (): Failure =>
  new Failure(502, 'automatos_unavailable', MESSAGES.automatosUnavailable);

/** The person's delete-all has begun: only DELETE /v1/me goes on. */
export const eraseInProgress = (): Failure => new Failure(409, 'erase_in_progress', MESSAGES.eraseInProgress);
/** A step of delete all that Automatos did not take; the same call carries on from it. */
export const eraseUnavailable = (): Failure => new Failure(502, 'automatos_unavailable', MESSAGES.eraseUnavailable);
/** Clerk did not delete the account; the same call carries on from it. */
export const eraseClerkUnavailable = (): Failure => new Failure(502, 'server_error', MESSAGES.eraseUnavailable);
export const memberNotFound = (): Failure => new Failure(404, 'member_not_found', MESSAGES.memberNotFound);
export const itemNotFound = (): Failure => new Failure(404, 'item_not_found', MESSAGES.itemNotFound);
export const reportUnavailable = (): Failure => new Failure(502, 'automatos_unavailable', MESSAGES.reportUnavailable);
/** A season that would share a day with another of the group's (docs/api.md). */
export const seasonOverlaps = (): Failure => new Failure(409, 'season_overlaps', MESSAGES.seasonOverlaps);
/** A season is already to come and the new one would not come before it, today. */
export const seasonWaiting = (): Failure => new Failure(409, 'season_waiting', MESSAGES.seasonWaiting);
/** A move of a season that has already started. */
export const seasonStarted = (): Failure => new Failure(409, 'season_started', MESSAGES.seasonStarted);
export const seasonNotFound = (): Failure => new Failure(404, 'season_not_found', MESSAGES.seasonNotFound);
/** A season whose first day is before today on the group's clock (the app's today was behind). */
export const seasonDatePassed = (): Failure => new Failure(409, 'season_date_passed', MESSAGES.seasonDatePassed);
/** A change to a season that has ended and is no longer the current one. */
export const seasonEnded = (): Failure => new Failure(409, 'season_ended', MESSAGES.seasonEnded);
/** The person's reports an hour are used up; `seconds` until one is free again. */
export const reportLimitReached = (seconds: number): Failure => new Failure(429, 'limit_reached', MESSAGES.reportLimit, seconds);

/** A coach's answer that would not read as a workout or a recipe, twice. */
export const draftFailed = (): Failure => new Failure(502, 'draft_failed', MESSAGES.draftFailed);
/** The person's book holds BOOK_MAX already. */
export const bookFull = (): Failure => new Failure(409, 'book_full', MESSAGES.bookFull);
/** The person holds PROGRAMMES_MAX already (programmes/store.ts). */
export const programmesFull = (): Failure => new Failure(409, 'programmes_full', MESSAGES.programmesFull);
/** A book item that is not the person's own or in their group's book. */
export const bookItemNotFound = (): Failure => new Failure(404, 'item_not_found', MESSAGES.bookItemNotFound);
/** An id the recipes and workouts library does not have (book/library-store.ts). */
export const libraryItemNotFound = (): Failure => new Failure(404, 'item_not_found', MESSAGES.libraryItemNotFound);
/** The week's challenge was done, swapped already, or there is none. */
export const challengeSettled = (): Failure => new Failure(409, 'challenge_settled', MESSAGES.challengeSettled);

/** The wording that names training together and a group's dinners is not on record (consent/shared.ts). */
export const sharedConsentRequired = (): Failure => new Failure(403, 'shared_consent_required', MESSAGES.sharedConsentRequired);
/** The person is in a room that has not ended, and has not finished, stopped or left it (docs/api.md, "Train together"). */
export const alreadyOpen = (): Failure => new Failure(409, 'already_open', MESSAGES.alreadyOpen);
/** A room that started more than ten minutes ago, to a person who is not in it. */
export const tooLate = (): Failure => new Failure(409, 'too_late', MESSAGES.tooLate);
/** A workout a room cannot be opened with: not there, not the person's or their group's, or a recipe. */
export const workoutNotFound = (): Failure => new Failure(404, 'item_not_found', MESSAGES.workoutNotFound);
/** A start by someone who did not open the room. */
export const roomNotYours = (): Failure => new Failure(403, 'not_yours', MESSAGES.roomNotYours);
/** A week of a group's dinners someone else shared, to a person who is not the owner (docs/api.md, "A group's dinners"). */
export const dinnersNotYours = (): Failure => new Failure(403, 'not_yours', MESSAGES.dinnersNotYours);
/** A thing on the list the person did not add, nor shared the week, nor owns the group. */
export const listItemNotYours = (): Failure => new Failure(403, 'not_yours', MESSAGES.listItemNotYours);
/** The group has dinners for the week, and the share did not ask to take their place. */
export const alreadyShared = (): Failure => new Failure(409, 'already_shared', MESSAGES.alreadyShared);
/** The list holds as many things people added as it may. */
export const listFull = (): Failure => new Failure(409, 'list_full', MESSAGES.listFull);
/** A thing that is not on the list, or not on it for this reader. */
export const listItemNotFound = (): Failure => new Failure(404, 'item_not_found', MESSAGES.listItemNotFound);

export type Envelope = Readonly<{ error: Readonly<{ code: ErrorCode; message: string; requestId: string }> }>;

export function envelopeOf(failure: Failure, requestId: string): Envelope {
  return { error: { code: failure.code, message: failure.message, requestId } };
}

export function sendFailure(res: Response, failure: Failure): void {
  if (failure.retryAfterSeconds !== null) res.setHeader('Retry-After', String(failure.retryAfterSeconds));
  if (failure.status === 401) res.setHeader('WWW-Authenticate', 'Bearer');
  res.status(failure.status).json(envelopeOf(failure, requestIdOf(res)));
}
