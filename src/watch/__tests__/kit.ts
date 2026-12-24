// The iPhone's side of the link over fakes, for the tests: a watch on the wire, a store in memory, the
// iPhone's own player over that store, a clock and ids that count. And the messages a watch would send.

import { createHash } from 'node:crypto';

import type { By } from '../../book/schemas';
import { memoryStorage } from '../../storage/encrypted-storage';
import { boards } from '../../boards/__tests__/fixtures';
import { WORKOUT } from '../../book/__tests__/fixtures';
import { today as fixture } from '../../today/__tests__/fixtures';
import { TodaySchema } from '../../today/schemas';
import { clearPlayer, readPlayer, writePlayer } from '../../workouts/kept';
import { playerReducer, startPlayer, type Player } from '../../workouts/player';
import type { LinkDeps } from '../desk';
import { linkKept } from '../kept';
import { createWatchLink } from '../link';
import { makeMessage, pack, writeMessage, type Body, type Kind, type Message } from '../messages';
import { answeredOf, figuresOf } from '../note';
import { createPort } from '../port';
import type { Thing } from '../shelf';
import { fakeWire } from './fake-wire';

/** Thursday 17 June 2027, a little after seven in the evening. */
export const EVENING = new Date(2027, 5, 17, 19, 5).getTime();
export const MINUTE = 60_000;
export const GROUP = Object.freeze({ id: 'g-lads', name: 'The lads' });
export const TOM = 'user_tom';
export const BOB = 'user_bob';

/** Today as its own tests have it, in the month these tests are in. */
export function today(overrides: Parameters<typeof fixture>[0] = {}) {
  const moved = JSON.stringify(fixture(overrides))
    .replaceAll('2027-01-31', '2027-06-30')
    .replaceAll('2027-01-', '2027-06-');
  return TodaySchema.parse(JSON.parse(moved));
}

export const thing = (title: string, more: Partial<Thing> = {}): Thing => ({
  itemId: `item-${title}`,
  type: 'strength',
  writer: null,
  programme: null,
  workout: { ...WORKOUT, title },
  ...more,
});

export const noteInput = (overrides: Parameters<typeof fixture>[0] = {}, at = EVENING) => {
  const read = today(overrides);
  return {
    figures: figuresOf({
      today: read,
      boards: boards(),
      group: GROUP,
      look: 'night-match',
      readAt: at,
      voice: false,
    }),
    answered: [...answeredOf(read)],
  };
};

export const started = (at: number, more: Partial<Player> = {}): Player => ({
  ...startPlayer({ itemId: 'item-a', type: 'strength', workout: WORKOUT, now: at }),
  ...more,
});

export const ended = (at: number, minutes = 25): Player =>
  playerReducer(started(at), { type: 'finish', now: at + minutes * MINUTE });

type KitOptions = Readonly<{
  store?: ReturnType<typeof memoryStorage>;
  /** The switch of keep-after-ended.ts. */
  keepAfterEnded?: boolean;
}>;

export function watchKit(options: KitOptions = {}) {
  const watch = fakeWire();
  const store = options.store ?? memoryStorage();
  const clock = { now: EVENING };
  const phone = { persistent: true, dry: 0, results: [] as [Player, boolean][] };
  /** The kinds the watch was opened for; the workout of the room, by when it began; and whose words that
   * is, null until the room has been read. */
  const opened = { types: [] as string[], roomAt: null as number | null, roomBy: null as By };
  /** Whose words each item of the book is. */
  const books = new Map<string, By>();
  const files = new Map<string, string>();
  let ids = 0;
  const uuid = () => {
    ids += 1;
    return `id-${String(ids).padStart(4, '0')}-${Math.random().toString(36).slice(2, 12).padEnd(10, '0')}`;
  };
  const deps: LinkDeps = {
    port: createPort(watch.wire),
    store: () => store,
    persistent: () => phone.persistent,
    now: () => clock.now,
    uuid,
    digest: async (text) => createHash('sha256').update(text).digest('hex'),
    player: {
      read: () => readPlayer(store, clock.now),
      act: (make) => {
        const kept = readPlayer(store, clock.now);
        if (kept !== null) writePlayer(store, playerReducer(kept, make(clock.now)));
      },
      put: (player) => writePlayer(store, player),
      putAway: (startedAt) => {
        if (readPlayer(store, clock.now)?.startedAt === startedAt) clearPlayer(store);
      },
      keepResults: (player, followed) => void phone.results.push([player, followed]),
    },
    startWatch: async (type, hasWatch) => {
      if (await hasWatch()) opened.types.push(type);
      return true;
    },
    roomBy: (player) => (player.startedAt === opened.roomAt ? opened.roomBy : undefined),
    bookBy: (itemId) => books.get(itemId) ?? null,
    files: {
      write: (id, text) => {
        files.set(id, text);
        return `file:///cache/watch-workouts/${id}.json`;
      },
      drop: (id) => void files.delete(id),
      dropAll: () => files.clear(),
    },
    keepAfterEnded: options.keepAfterEnded ?? true,
    onDry: () => {
      phone.dry += 1;
    },
  };
  const link = createWatchLink(deps);
  const kept = linkKept(() => store);
  /** The mark the phone has now, as the watch would have been sent it. */
  const mark = () => kept.link.get()?.mark ?? 'no-mark-here-0000';
  const text = <K extends Kind>(
    kind: K,
    body: Body<K>,
    stamp: Partial<{ id: string; mark: string; at: number }> = {},
  ): string => {
    const message = makeMessage(kind, { id: uuid(), mark: mark(), at: clock.now, ...stamp }, body);
    const written = writeMessage(message as Message, 'watch');
    if (written === null) throw new Error(`the watch could not say that ${kind}`);
    return written;
  };
  return {
    watch,
    store,
    clock,
    phone,
    startedFor: opened,
    books,
    files,
    link,
    kept,
    mark,
    text,
    uuid,
    /** What the library hands over: our dictionary with its own id beside it. */
    asMessage: (one: string) => ({ ...pack([one]), id: 'the-library-s-own' }),
    /** The iPhone's own player changed, as its hook tells the link. */
    playerNow: () => link.player(readPlayer(store, clock.now)),
    /** The app opened, with somebody signed in and Today read. */
    opened: async (person = TOM) => {
      link.start();
      await link.person(person);
      link.note(noteInput());
      await watch.settle();
    },
  };
}
export type Kit = ReturnType<typeof watchKit>;
