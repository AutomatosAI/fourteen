// Every route under /v1, in one table: its method, its path, whether it runs behind the consent
// gate, and its handlers. app.ts mounts each behind the sign-in check and the per-person limit, then
// the gate where it says so. server/route-manifest.json lists the same routes, and
// src/__tests__/route-manifest.test.ts fails when the two differ.
//
// Open before consent: GET /v1/me and POST /v1/consent (the app needs them to show and record the
// wording), DELETE /v1/me (delete all needs no consent), and the two push-token routes (a phone
// registers at sign-in; nothing is pushed before consent). Every other route answers 403
// consent_required until it is on record on the server and in Automatos (http/consent-gate.ts).
// Once a person's delete-all has begun, every route but DELETE /v1/me answers 409
// erase_in_progress (http/erase-guard.ts).

import type { RequestHandler } from 'express';

import { sharedReads } from '../chat/shared-reads.js';
import { tuningOf, type AppDeps } from '../deps.js';
import { personLimit } from '../http/person-limit.js';
import { getChat } from './chat.js';
import { getChatLive } from './chat-live.js';
import { postChatMessage } from './chat-post.js';
import { postCoachTurn } from './coaches.js';
import { deleteMemories, deleteMemory, getMemories } from './memories.js';
import { deletePintFollowUp, postPint } from './pint.js';
import { postConsent } from './consent.js';
import { deleteCheckIn, postCheckIn, putDryDay, putTargets } from './days.js';
import { getCurrentGroup, patchCurrentGroup, postGroup } from './groups.js';
import { postSeason, putSeasonDates } from './seasons.js';
import { deleteInvite, getInvite, postInvite, postJoin } from './invites.js';
import { getMe, putName } from './me.js';
import { deleteBlock, getBlocks, putBlock } from './blocks.js';
import { deleteMe, deleteMember, postLeave } from './leaving.js';
import { deletePushToken, putPushToken } from './push-tokens.js';
import { postReport } from './reports.js';
import { deleteBookItem, deleteBookShare, getBook, postBook, postBookCopy, putBookShare } from './book.js';
import { getBookLibrary, getBookLibraryItem } from './book-library.js';
import { postChallengeSwap } from './challenge.js';
import { deleteCheer, putCheer } from './cheers.js';
import { deleteBigNight, getBigNights, putBigNight } from './big-nights.js';
import { deleteDinners, getDinners, putDinners } from './dinners.js';
import { postDinnersDraft, postProgrammeDraft, postRecipeDraft, postWorkoutDraft } from './drafts.js';
import { deletePlan, putPlan } from './plans.js';
import { deleteProgramme, getProgrammes, postProgramme } from './programmes.js';
import { getNotifications, getSharing, putNotifications, putSharing } from './switches.js';
import { photosConsent } from '../photos/consent.js';
import { deleteCheckInPhoto, deletePhoto, getPhoto, postChatPhoto, putCheckInPhoto } from '../photos/routes.js';
import { postPhoto } from '../photos/upload.js';
import { getMovePicture, postMoveLookup } from '../moves/routes.js';
import { postRecipeFigures } from '../catalogue/routes.js';
import { getLibraryFilters, getLibraryMove, postLibrarySearch } from '../library/routes.js';
import { deleteWeekPlanDay, getWeekPlan, postWeekProposal, putWeekPlan } from './week-plan.js';
import { getBoards, getMyDays, getToday } from './today.js';
import { deleteWeightShare, putWeightShare } from './weight-share.js';
import { deleteActivityShare, putActivityShare } from './activity-share.js';
import { postTrainingNow } from './training-now.js';
import { putCounting } from './counting.js';
import { groupDinnerRoutes } from './dinners-shared.js';
import { recipePictureRoutes } from './recipe-pictures.js';
import { togetherRoutes } from './together.js';
import { deleteGoal, deleteGoalShare, putGoal, putGoalShare } from './goal.js';
import { deleteLeagueTeam, getCurrentLeague, postLeague, postLeagueJoin, postLeagueLeave, putLeagueCount } from './leagues.js';

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type V1Route = Readonly<{
  method: Method;
  /** Express's pattern: `:name` for a parameter. */
  path: string;
  gated: boolean;
  /** Takes an invite's or a league's code: runs behind the wrong-code limit. */
  takesCode?: true;
  /** Runs after the gate, before the handler (a route's own limit). */
  before?: readonly RequestHandler[];
  /** In place of the per-person limit on every route: a route with a bucket of its own. */
  ownLimit?: RequestHandler;
  /** Goes on once the person's delete-all has begun (DELETE /v1/me only). */
  whileErasing?: true;
  /** Reads a body up to LONG_BODY_LIMIT, after everything above (http/json-body.ts). */
  longBody?: true;
  handler: RequestHandler;
}>;

/** The group-post limit: its own bucket per person, beside the per-person one on every route. */
function postLimit(deps: AppDeps): RequestHandler {
  const tuning = tuningOf(deps);
  return personLimit({ burst: tuning.postBurst, refillMs: tuning.postRefillMs, now: () => deps.now().getTime(), log: deps.log });
}

/** The limit on the settings, push-token, leave, block, report and delete-all routes. */
function writeLimit(deps: AppDeps): RequestHandler {
  const tuning = tuningOf(deps);
  return personLimit({ burst: tuning.writeBurst, refillMs: tuning.writeRefillMs, now: () => deps.now().getTime(), log: deps.log });
}

function sliceDRoutes(deps: AppDeps): readonly V1Route[] {
  const writes = [writeLimit(deps)];
  return [
    { method: 'GET', path: '/v1/me/sharing', gated: true, handler: getSharing(deps) },
    { method: 'PUT', path: '/v1/me/sharing', gated: true, before: writes, handler: putSharing(deps) },
    { method: 'GET', path: '/v1/me/notifications', gated: true, handler: getNotifications(deps) },
    { method: 'PUT', path: '/v1/me/notifications', gated: true, before: writes, handler: putNotifications(deps) },
    { method: 'PUT', path: '/v1/me/push-token', gated: false, before: writes, handler: putPushToken(deps) },
    { method: 'DELETE', path: '/v1/me/push-token', gated: false, before: writes, handler: deletePushToken(deps) },
    { method: 'POST', path: '/v1/groups/current/leave', gated: true, before: writes, handler: postLeave(deps) },
    { method: 'DELETE', path: '/v1/groups/current/members/:memberId', gated: true, before: writes, handler: deleteMember(deps) },
    { method: 'DELETE', path: '/v1/me', gated: false, whileErasing: true, before: writes, handler: deleteMe(deps) },
    { method: 'GET', path: '/v1/blocks', gated: true, handler: getBlocks(deps) },
    { method: 'PUT', path: '/v1/blocks/:memberId', gated: true, before: writes, handler: putBlock(deps) },
    { method: 'DELETE', path: '/v1/blocks/:memberId', gated: true, before: writes, handler: deleteBlock(deps) },
    { method: 'POST', path: '/v1/reports', gated: true, before: writes, handler: postReport(deps) },
  ];
}

/** PRD-003 US-303: Share as percent, and steps and distance shared with a group, behind the write limit. */
function weightShareRoutes(deps: AppDeps): readonly V1Route[] {
  const writes = [writeLimit(deps)];
  return [
    { method: 'PUT', path: '/v1/me/weight-share', gated: true, before: writes, handler: putWeightShare(deps) },
    { method: 'DELETE', path: '/v1/me/weight-share', gated: true, before: writes, handler: deleteWeightShare(deps) },
    { method: 'PUT', path: '/v1/me/activity-share/:kind', gated: true, before: writes, handler: putActivityShare(deps) },
    { method: 'DELETE', path: '/v1/me/activity-share/:kind', gated: true, before: writes, handler: deleteActivityShare(deps) },
  ];
}

/** PRD-004 US-413 and US-417: training now and the weekly counts' switch, behind the write limit. */
function usageRoutes(deps: AppDeps): readonly V1Route[] {
  const writes = [writeLimit(deps)];
  return [
    { method: 'POST', path: '/v1/training-now', gated: true, before: writes, handler: postTrainingNow(deps) },
    { method: 'PUT', path: '/v1/me/counting', gated: true, before: writes, handler: putCounting(deps) },
  ];
}

/** PRD-002 part B: drafts, the book, the week's challenge, cheers and plans. A draft is a coach
 * turn (its own limits: chat/turn-guard.ts); every write here is behind the write limit too. */
function everyDayRoutes(deps: AppDeps): readonly V1Route[] {
  const writes = [writeLimit(deps)];
  const cheer = '/v1/groups/current/chat/events/:id/cheer';
  return [
    { method: 'POST', path: '/v1/workouts/drafts', gated: true, handler: postWorkoutDraft(deps) },
    { method: 'POST', path: '/v1/recipes/drafts', gated: true, handler: postRecipeDraft(deps) },
    { method: 'GET', path: '/v1/book', gated: true, handler: getBook(deps) },
    { method: 'POST', path: '/v1/book', gated: true, before: writes, handler: postBook(deps) },
    // PRD-007: the recipes and workouts library, the same for everyone. Reads, so no write limit.
    { method: 'GET', path: '/v1/book/library', gated: true, handler: getBookLibrary(deps) },
    { method: 'GET', path: '/v1/book/library/:id', gated: true, handler: getBookLibraryItem(deps) },
    { method: 'DELETE', path: '/v1/book/:id', gated: true, before: writes, handler: deleteBookItem(deps) },
    { method: 'PUT', path: '/v1/book/:id/share', gated: true, before: writes, handler: putBookShare(deps) },
    { method: 'DELETE', path: '/v1/book/:id/share', gated: true, before: writes, handler: deleteBookShare(deps) },
    { method: 'POST', path: '/v1/book/:id/copy', gated: true, before: writes, handler: postBookCopy(deps) },
    { method: 'POST', path: '/v1/groups/current/challenge/swap', gated: true, before: writes, handler: postChallengeSwap(deps) },
    { method: 'PUT', path: cheer, gated: true, before: writes, handler: putCheer(deps) },
    { method: 'DELETE', path: cheer, gated: true, before: writes, handler: deleteCheer(deps) },
    { method: 'PUT', path: '/v1/plans/:date', gated: true, before: writes, handler: putPlan(deps) },
    { method: 'DELETE', path: '/v1/plans/:date', gated: true, before: writes, handler: deletePlan(deps) },
  ];
}

/** PRD-004 US-404 and US-411: Chef's dinners for a week and Trainer's programmes. The drafts are coach
 * turns with their own limits; the writes are behind the write limit. */
function dinnerAndProgrammeRoutes(deps: AppDeps): readonly V1Route[] {
  const writes = [writeLimit(deps)];
  return [
    { method: 'POST', path: '/v1/dinners/drafts', gated: true, handler: postDinnersDraft(deps) },
    { method: 'GET', path: '/v1/dinners/:week', gated: true, handler: getDinners(deps) },
    { method: 'PUT', path: '/v1/dinners/:week', gated: true, before: writes, longBody: true, handler: putDinners(deps) },
    { method: 'DELETE', path: '/v1/dinners/:week', gated: true, before: writes, handler: deleteDinners(deps) },
    { method: 'POST', path: '/v1/programmes/drafts', gated: true, handler: postProgrammeDraft(deps) },
    { method: 'GET', path: '/v1/programmes', gated: true, handler: getProgrammes(deps) },
    { method: 'POST', path: '/v1/programmes', gated: true, before: writes, longBody: true, handler: postProgramme(deps) },
    { method: 'DELETE', path: '/v1/programmes/:id', gated: true, before: writes, handler: deleteProgramme(deps) },
  ];
}

/** PRD-004's week: the week plan and big nights told to a group, the writes behind the write limit. */
function weekRoutes(deps: AppDeps): readonly V1Route[] {
  const writes = [writeLimit(deps)];
  return [
    { method: 'POST', path: '/v1/week-plan/proposal', gated: true, handler: postWeekProposal(deps) },
    { method: 'GET', path: '/v1/week-plan', gated: true, handler: getWeekPlan(deps) },
    { method: 'PUT', path: '/v1/week-plan', gated: true, before: writes, handler: putWeekPlan(deps) },
    { method: 'DELETE', path: '/v1/week-plan/days/:date', gated: true, before: writes, handler: deleteWeekPlanDay(deps) },
    { method: 'GET', path: '/v1/big-nights', gated: true, handler: getBigNights(deps) },
    { method: 'PUT', path: '/v1/big-nights/:date', gated: true, before: writes, handler: putBigNight(deps) },
    { method: 'DELETE', path: '/v1/big-nights/:date', gated: true, before: writes, handler: deleteBigNight(deps) },
  ];
}

/** Photos (photos/): behind the photos' own consent too; the writes behind the write limit. */
function photoRoutes(deps: AppDeps, chat: AppDeps & Readonly<{ reads: ReturnType<typeof sharedReads> }>): readonly V1Route[] {
  const consent = photosConsent(deps);
  const writes = [consent, writeLimit(deps)];
  return [
    { method: 'POST', path: '/v1/photos', gated: true, before: writes, handler: postPhoto(deps) },
    { method: 'GET', path: '/v1/photos/:id', gated: true, handler: getPhoto(deps) },
    { method: 'DELETE', path: '/v1/photos/:id', gated: true, before: [writeLimit(deps)], handler: deletePhoto(deps) },
    { method: 'POST', path: '/v1/groups/current/chat/photos', gated: true, before: [consent, postLimit(deps)], handler: postChatPhoto(chat) },
    { method: 'PUT', path: '/v1/check-ins/:date/photo', gated: true, before: writes, handler: putCheckInPhoto(deps) },
    { method: 'DELETE', path: '/v1/check-ins/:date/photo', gated: true, before: [writeLimit(deps)], handler: deleteCheckInPhoto(deps) },
  ];
}

/** PRD-004 US-414: pictures of the moves, and PRD-006's library, from what this server keeps. Reads, so no write limit. */
function moveRoutes(deps: AppDeps): readonly V1Route[] {
  return [
    { method: 'POST', path: '/v1/moves/lookup', gated: true, handler: postMoveLookup(deps) },
    { method: 'GET', path: '/v1/moves/pictures/:id', gated: true, handler: getMovePicture(deps) },
    // PRD-006: the moves library, every move of the copy kept here. Reads; filters before the id.
    { method: 'POST', path: '/v1/moves/library/search', gated: true, handler: postLibrarySearch(deps) },
    { method: 'GET', path: '/v1/moves/library/filters', gated: true, handler: getLibraryFilters(deps) },
    { method: 'GET', path: '/v1/moves/library/:id', gated: true, handler: getLibraryMove(deps) },
    // PRD-005 US-506: a recipe's figure a portion, from the catalogue's values. Numbers only; a read.
    { method: 'POST', path: '/v1/recipe-figures', gated: true, handler: postRecipeFigures(deps) },
  ];
}

/** PRD-004 US-408: leagues. Joining takes a code, so it runs behind the wrong-code limit too. */
function leagueRoutes(deps: AppDeps): readonly V1Route[] {
  const writes = [writeLimit(deps)];
  return [
    { method: 'POST', path: '/v1/leagues', gated: true, before: writes, handler: postLeague(deps) },
    { method: 'POST', path: '/v1/leagues/join', gated: true, takesCode: true, before: writes, handler: postLeagueJoin(deps) },
    { method: 'GET', path: '/v1/leagues/current', gated: true, handler: getCurrentLeague(deps) },
    { method: 'POST', path: '/v1/leagues/current/leave', gated: true, before: writes, handler: postLeagueLeave(deps) },
    { method: 'DELETE', path: '/v1/leagues/current/teams/:teamId', gated: true, before: writes, handler: deleteLeagueTeam(deps) },
    { method: 'PUT', path: '/v1/me/league-count', gated: true, before: writes, handler: putLeagueCount(deps) },
  ];
}

/** PRD-004 US-410: the group's goal and the figure a member adds to it. */
function goalRoutes(deps: AppDeps): readonly V1Route[] {
  const writes = [writeLimit(deps)];
  return [
    { method: 'PUT', path: '/v1/groups/current/goal', gated: true, before: writes, handler: putGoal(deps) },
    { method: 'DELETE', path: '/v1/groups/current/goal', gated: true, before: writes, handler: deleteGoal(deps) },
    { method: 'PUT', path: '/v1/me/goal-share', gated: true, before: writes, handler: putGoalShare(deps) },
    { method: 'DELETE', path: '/v1/me/goal-share', gated: true, before: writes, handler: deleteGoalShare(deps) },
  ];
}

/** PRD-009: the library's recipe pictures, training together and a group's dinners, each table beside its handlers. */
function sharedRoutes(deps: AppDeps): readonly V1Route[] {
  const writes = [writeLimit(deps)];
  return [...recipePictureRoutes(deps), ...togetherRoutes(deps, writes), ...groupDinnerRoutes(deps, writes)];
}

export function v1Routes(deps: AppDeps): readonly V1Route[] {
  const chat = { ...deps, reads: sharedReads() };
  return [
    { method: 'GET', path: '/v1/me', gated: false, handler: getMe(deps) },
    { method: 'POST', path: '/v1/consent', gated: false, handler: postConsent(deps) },
    { method: 'PUT', path: '/v1/me/name', gated: true, handler: putName(deps) },
    { method: 'POST', path: '/v1/groups', gated: true, handler: postGroup(deps) },
    { method: 'GET', path: '/v1/groups/current', gated: true, handler: getCurrentGroup(deps) },
    { method: 'PATCH', path: '/v1/groups/current', gated: true, handler: patchCurrentGroup(deps) },
    { method: 'POST', path: '/v1/groups/current/seasons', gated: true, handler: postSeason(deps) },
    { method: 'PUT', path: '/v1/groups/current/seasons/:id/dates', gated: true, handler: putSeasonDates(deps) },
    { method: 'POST', path: '/v1/groups/current/invite', gated: true, handler: postInvite(deps) },
    { method: 'DELETE', path: '/v1/groups/current/invite', gated: true, handler: deleteInvite(deps) },
    { method: 'GET', path: '/v1/invites/:code', gated: true, takesCode: true, handler: getInvite(deps) },
    { method: 'POST', path: '/v1/invites/:code/join', gated: true, takesCode: true, handler: postJoin(deps) },
    { method: 'PUT', path: '/v1/me/targets', gated: true, handler: putTargets(deps) },
    { method: 'PUT', path: '/v1/dry-days/:date', gated: true, handler: putDryDay(deps) },
    { method: 'POST', path: '/v1/check-ins', gated: true, handler: postCheckIn(deps) },
    { method: 'DELETE', path: '/v1/check-ins/:date', gated: true, handler: deleteCheckIn(deps) },
    { method: 'GET', path: '/v1/today', gated: true, handler: getToday(deps) },
    { method: 'GET', path: '/v1/me/days', gated: true, handler: getMyDays(deps) },
    { method: 'GET', path: '/v1/boards', gated: true, handler: getBoards(deps) },
    { method: 'POST', path: '/v1/coaches/:coach/turns', gated: true, handler: postCoachTurn(deps) },
    { method: 'GET', path: '/v1/memories', gated: true, handler: getMemories(deps) },
    { method: 'DELETE', path: '/v1/memories', gated: true, handler: deleteMemories(deps) },
    { method: 'DELETE', path: '/v1/memories/:id', gated: true, handler: deleteMemory(deps) },
    { method: 'GET', path: '/v1/groups/current/chat', gated: true, handler: getChat(chat) },
    { method: 'GET', path: '/v1/groups/current/chat/live', gated: true, handler: getChatLive(deps) },
    {
      method: 'POST',
      path: '/v1/groups/current/chat/messages',
      gated: true,
      before: [postLimit(deps)],
      handler: postChatMessage(chat),
    },
    { method: 'POST', path: '/v1/pint', gated: true, handler: postPint(deps) },
    { method: 'DELETE', path: '/v1/pint/follow-up', gated: true, handler: deletePintFollowUp(deps) },
    ...sliceDRoutes(deps),
    ...everyDayRoutes(deps),
    ...dinnerAndProgrammeRoutes(deps),
    ...weekRoutes(deps),
    ...photoRoutes(deps, chat),
    ...weightShareRoutes(deps),
    ...usageRoutes(deps),
    ...moveRoutes(deps),
    ...leagueRoutes(deps),
    ...goalRoutes(deps),
    ...sharedRoutes(deps),
  ];
}
