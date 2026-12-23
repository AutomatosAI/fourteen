// Sharing the person's kept week with a group (PRD-009 US-904; docs/api.md, "A group's dinners"):
// what each answer means. When the group has dinners for the week already, they are read to say
// whose, and nothing takes their place without being asked for. The sharer and the owner may; anyone
// else is told who can. A read that finds nothing after that answer means the two are apart by a
// block. Pure over its two calls.

import { isApiError } from '../api/errors';
import type { GroupDinners } from './schemas';
import { SHARE_COPY } from './strings';

export type ShareCalls = Readonly<{
  share: (replace: boolean) => Promise<GroupDinners>;
  read: () => Promise<GroupDinners>;
}>;

export type ShareResult =
  | Readonly<{ kind: 'shared'; dinners: GroupDinners }>
  /** Someone's are there and may be replaced; `by` null when their words are held back. */
  | Readonly<{ kind: 'ask'; by: string | null }>
  /** The person's own are there. */
  | Readonly<{ kind: 'ask_own' }>
  | Readonly<{ kind: 'not_yours'; by: string | null }>
  | Readonly<{ kind: 'apart' }>
  | Readonly<{ kind: 'consent' }>
  | Readonly<{ kind: 'none_kept' }>
  | Readonly<{ kind: 'week_gone' }>
  | Readonly<{ kind: 'failed'; error: unknown }>;

const REFUSALS: Readonly<Record<string, ShareResult>> = Object.freeze({
  shared_consent_required: { kind: 'consent' },
  not_found: { kind: 'none_kept' },
  invalid_request: { kind: 'week_gone' },
  not_yours: { kind: 'not_yours', by: null },
});

const codeOf = (error: unknown) => (isApiError(error) ? (error.code ?? '') : '');

function refused(error: unknown): ShareResult {
  const code = codeOf(error);
  return Object.hasOwn(REFUSALS, code)
    ? (REFUSALS[code] as ShareResult)
    : { kind: 'failed', error };
}

/** Takes the place of what the group has, once asked for. */
export async function replaceShared(calls: ShareCalls): Promise<ShareResult> {
  try {
    return { kind: 'shared', dinners: await calls.share(true) };
  } catch (error) {
    return refused(error);
  }
}

type Who = Readonly<{
  /** The person owns the group. */
  owner: boolean;
  /** They pressed "Share again": their own are replaced with no second question. */
  again: boolean;
}>;

async function onTaken(calls: ShareCalls, who: Who): Promise<ShareResult> {
  const there = await calls.read();
  if (there.kind === 'none') return { kind: 'apart' };
  if (there.kind === 'held') return { kind: who.owner ? 'ask' : 'not_yours', by: null };
  if (there.by.you) return who.again ? replaceShared(calls) : { kind: 'ask_own' };
  return { kind: who.owner ? 'ask' : 'not_yours', by: there.by.displayName };
}

export async function shareWeek(calls: ShareCalls, who: Who): Promise<ShareResult> {
  try {
    return { kind: 'shared', dinners: await calls.share(false) };
  } catch (error) {
    if (codeOf(error) !== 'already_shared') return refused(error);
  }
  try {
    return await onTaken(calls, who);
  } catch (error) {
    return { kind: 'failed', error };
  }
}

export type ShareSays =
  /** Done: said in passing. */
  | Readonly<{ kind: 'done'; words: string }>
  /** A question before anyone's dinners are replaced. */
  | Readonly<{ kind: 'ask'; body: string }>
  /** A line under the button. */
  | Readonly<{ kind: 'note'; words: string }>
  | Readonly<{ kind: 'consent' }>;

/** What a result says about the group named; `failed` words come from the error's kind. */
export function saysOf(
  result: ShareResult,
  group: string,
  words: (error: unknown) => string,
): ShareSays {
  const note = (line: string): ShareSays => ({ kind: 'note', words: line });
  switch (result.kind) {
    case 'shared':
      return { kind: 'done', words: SHARE_COPY.done(group) };
    case 'ask':
      return { kind: 'ask', body: SHARE_COPY.replaceBody(result.by, group) };
    case 'ask_own':
      return { kind: 'ask', body: SHARE_COPY.replaceOwnBody(group) };
    case 'not_yours':
      return note(SHARE_COPY.notYours(result.by, group));
    case 'apart':
      return note(SHARE_COPY.apart(group));
    case 'none_kept':
      return note(SHARE_COPY.noneKept);
    case 'week_gone':
      return note(SHARE_COPY.weekGone);
    case 'failed':
      return note(words(result.error));
    case 'consent':
      return { kind: 'consent' };
  }
}
