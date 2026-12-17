// One request at a time for each group's figure: a tap on the switch and the quiet updates
// (sync.ts) wait for the one before, so an older figure never lands over a newer one. A failure
// ends only its own turn. Pure.

export type Turns = <T>(groupId: string, work: () => Promise<T>) => Promise<T>;

export function createTurns(): Turns {
  let last: ReadonlyMap<string, Promise<unknown>> = new Map();
  return (groupId, work) => {
    const before = last.get(groupId) ?? Promise.resolve();
    const now = before.then(() => work());
    last = new Map([...last, [groupId, now.catch(() => undefined)]]);
    return now;
  };
}
