// The Asks the watch makes of the iPhone (docs/watch-link.md, `act`, `pint` and `answer`): what was
// tapped for a workout the iPhone has, and the pint button. Each is done now or refused now. None is
// ever written anywhere: a press that nobody is waiting for any more must not go to the group, so its
// age is looked at when it is read, and again after the app has had to start for it, at the last moment
// before it would be sent. The answer `done` for the pint button means the server has it. Pure over
// the desk's ports.

import { isApiError } from '../api/errors';
import type { SendResult } from '../coaches/turns';
import { memoryStore } from '../lib/memory-store';
import type { PlayerAction } from '../workouts/player';
import type { Desk } from './desk';
import { makeMessage, type Body, type Message, type MessageOf } from './messages';
import { admit, ASK_LATE_MS, isLate } from './messages-rules';
import type { Reply, Result } from './port';

/** Tells that group, as the iPhone's own sheet does (src/pint). */
export type Press = (groupId: string) => Promise<SendResult>;

export type AskPorts = Readonly<{
  /** The iPhone's workout after it was acted on, as the watch is to have it. */
  acted: () => Message | null;
}>;

export type Asks = Readonly<{
  take: (ask: MessageOf<'act'> | MessageOf<'pint'>, reply: Reply) => void;
  /** An Ask that could not be read is still answered. */
  unread: (reply: Reply) => void;
  /** How the pint button is pressed, while a session is signed in; null when none is. */
  setPress: (press: Press | null) => void;
}>;

const answered = (desk: Desk, result: Result): Message =>
  makeMessage(
    'answer',
    { id: desk.deps.uuid(), mark: desk.person()?.mark ?? null, at: desk.deps.now() },
    { result },
  ) as Message;

const actionOf =
  ({ action, step }: Body<'act'>) =>
  (now: number): PlayerAction =>
    action === 'done' || action === 'skip'
      ? { type: action, now, step: step ?? -1 }
      : { type: action, now };

/** Why the Ask is not to be acted on now; null when it is. */
function refusalOf(desk: Desk, ask: Message): Result | null {
  const mark = desk.person()?.mark ?? null;
  if (mark === null || admit(ask, { mark, seen: [] }) !== 'take') return 'signed_out';
  return isLate(ask, desk.deps.now()) ? 'late' : null;
}

function act(desk: Desk, ask: MessageOf<'act'>, ports: AskPorts): readonly Message[] {
  const refused = refusalOf(desk, ask);
  if (refused !== null) return [answered(desk, refused)];
  const { now } = desk.kept.runs.get();
  if (now?.owner !== 'phone' || now.state.run !== ask.body.run) return [answered(desk, 'not_here')];
  if (desk.deps.player.read()?.startedAt === now.state.player.startedAt) {
    desk.deps.player.act(actionOf(ask.body));
  }
  const state = ports.acted();
  return state === null ? [answered(desk, 'not_here')] : [answered(desk, 'done'), state];
}

export function resultOf(sent: SendResult): Result {
  switch (sent.kind) {
    case 'sent':
      return 'done';
    case 'busy':
      return 'busy';
    case 'refused':
      return isApiError(sent.error) && sent.error.kind === 'network' ? 'no_signal' : 'refused';
    default:
      return 'refused';
  }
}

export function createAsks(desk: Desk, ports: AskPorts): Asks {
  const press = memoryStore<Readonly<{ press: Press | null }>>({ press: null });

  /** The press once a session can make one, or null when the Ask has grown too old to wait for it. */
  function pressBefore(until: number): Promise<Press | null> {
    const there = press.get().press;
    if (there !== null) return Promise.resolve(there);
    return new Promise((done) => {
      const settle = (found: Press | null) => {
        stop();
        clearTimeout(timer);
        done(found);
      };
      const timer = setTimeout(() => settle(null), Math.max(0, until - desk.deps.now()));
      const stop = press.subscribe(() => {
        const found = press.get().press;
        if (found !== null) settle(found);
      });
    });
  }

  async function pint(ask: MessageOf<'pint'>): Promise<Result> {
    const refused = refusalOf(desk, ask);
    if (refused !== null) return refused;
    const found = await pressBefore(ask.at + ASK_LATE_MS);
    if (found === null) return 'late';
    // the last moment before it is sent: the person may have gone, or the wait been too long
    const since = refusalOf(desk, ask);
    if (since !== null) return since;
    try {
      return resultOf(await found(ask.body.group));
    } catch {
      return 'refused';
    }
  }

  return Object.freeze({
    take: (ask: MessageOf<'act'> | MessageOf<'pint'>, reply: Reply) => {
      if (ask.kind === 'act') return reply(act(desk, ask, ports));
      void pint(ask).then((result) => reply([answered(desk, result)]));
    },
    unread: (reply: Reply) => reply([answered(desk, 'unread')]),
    setPress: (next: Press | null) => press.update(() => ({ press: next })),
  });
}
