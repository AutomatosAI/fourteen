// One request at a time for each group's share (Share as percent, US-303): a start, an update and a
// stop for one group never overlap, each waiting for the one before to end. A stop aborts the
// updates already on their way, and while it is in hand no new update goes and the phone does not
// follow the server for that group. The time the phone last started or stopped a group's share is
// kept, so an answer fetched before it is never taken as the truth (use-weight-share.ts). Held in
// memory only: no figure, only group ids and times.

export type ShareLanes = Readonly<{
  /** Runs `work` once every earlier request for the group has ended, failed or not. */
  queue: <T>(groupId: string, work: () => Promise<T>) => Promise<T>;
  /** An update on its way, aborted by the next stop for its group; call the answer when it ends. */
  track: (groupId: string, controller: AbortController) => () => void;
  /** A stop is in hand: updates on their way are aborted, and no new one starts until it ends. */
  beginStop: (groupId: string) => void;
  endStop: (groupId: string) => void;
  stopping: (groupId: string) => boolean;
  /** Notes that the phone has just started or stopped the group's share. */
  noteChanged: (groupId: string) => void;
  /** When the phone last started or stopped the group's share, in ms; 0 when never. */
  changedAt: (groupId: string) => number;
}>;

type Lane = Readonly<{
  tail: Promise<unknown>;
  updates: readonly AbortController[];
  stops: number;
  changedAt: number;
}>;

const EMPTY: Lane = { tail: Promise.resolve(), updates: [], stops: 0, changedAt: 0 };

export function createLanes(now: () => number = Date.now): ShareLanes {
  let lanes: Readonly<Record<string, Lane>> = {};
  const laneOf = (groupId: string): Lane => lanes[groupId] ?? EMPTY;
  const change = (groupId: string, next: (lane: Lane) => Partial<Lane>) => {
    const lane = laneOf(groupId);
    lanes = { ...lanes, [groupId]: { ...lane, ...next(lane) } };
  };
  return {
    queue: (groupId, work) => {
      const run = laneOf(groupId)
        .tail.catch(() => undefined)
        .then(work);
      change(groupId, () => ({ tail: run.catch(() => undefined) }));
      return run;
    },
    track: (groupId, controller) => {
      change(groupId, (lane) => ({ updates: [...lane.updates, controller] }));
      return () =>
        change(groupId, (lane) => ({
          updates: lane.updates.filter((each) => each !== controller),
        }));
    },
    beginStop: (groupId) => {
      laneOf(groupId).updates.forEach((controller) => controller.abort());
      change(groupId, (lane) => ({ stops: lane.stops + 1, updates: [] }));
    },
    endStop: (groupId) => change(groupId, (lane) => ({ stops: Math.max(lane.stops - 1, 0) })),
    stopping: (groupId) => laneOf(groupId).stops > 0,
    noteChanged: (groupId) => change(groupId, () => ({ changedAt: now() })),
    changedAt: (groupId) => laneOf(groupId).changedAt,
  };
}
