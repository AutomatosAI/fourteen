// Checks in flight for key ids not yet known (backend.ts). A token whose unknown key id is already
// being checked waits for that check to end, spending nothing, then goes on to the key-id limit:
// free if that token verified (its key id is known now), its own unit if not. So a phone's first
// few calls at once, after a deploy, spend one unit between them rather than one each. Only checks
// that already spent a unit are recorded, and each leaves when it ends, so the table stays small.

export type InFlight = Readonly<{
  /** The check in flight for this key id, if any: settles when it ends, and never rejects. */
  of: (keyId: string) => Promise<void> | undefined;
  /** Records this check for its key id unless one is already recorded; returns the check unchanged. */
  record: <T>(keyId: string, check: Promise<T>) => Promise<T>;
}>;

export function inFlightOf(): InFlight {
  const checking = new Map<string, Promise<void>>();
  const record = <T>(keyId: string, check: Promise<T>): Promise<T> => {
    if (checking.has(keyId)) return check;
    const settled = check.then(
      () => undefined,
      () => undefined,
    );
    checking.set(keyId, settled);
    void settled.then(() => checking.delete(keyId));
    return check;
  };
  return Object.freeze({ of: (keyId: string) => checking.get(keyId), record });
}
