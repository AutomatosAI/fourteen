// A count per bucket inside a fixed window, kept in memory (one table per replica), for the
// per-address limits (http/address-limit.ts, http/refusal-limit.ts), the wrong-code limit
// (http/wrong-code-limit.ts) and the key-id limit (clerk/key-ids.ts). At most `maxTracked` buckets: when full, the one counted least recently is
// forgotten (it starts again at nothing). Pure: the caller passes the time.

export type WindowLimits = Readonly<{ perWindow: number; windowMs: number; maxTracked: number }>;

export type Windows = Readonly<{
  /** Counts one for the bucket, in its open window or a new one. */
  record: (key: string, at: number) => void;
  /** Takes back one counted at `at`, if the window it was counted in is still open (else nothing). */
  refund: (key: string, at: number) => void;
  /** Whether the bucket's open window is full. */
  full: (key: string, at: number) => boolean;
  /** Seconds until the bucket's window ends (at least 1). */
  waitSeconds: (key: string, at: number) => number;
}>;

type Window = Readonly<{ count: number; startedAt: number }>;

const MS_PER_SECOND = 1000;

export function windowsOf(limits: WindowLimits): Windows {
  const windows = new Map<string, Window>(); // counted least recently first; owned by this table
  const open = (key: string, at: number): Window | undefined => {
    const window = windows.get(key);
    return window !== undefined && at - window.startedAt < limits.windowMs ? window : undefined;
  };
  const record = (key: string, at: number): void => {
    const current = open(key, at);
    windows.delete(key);
    const [oldest] = windows.keys();
    if (windows.size >= limits.maxTracked && oldest !== undefined) windows.delete(oldest);
    windows.set(key, current === undefined ? { count: 1, startedAt: at } : { ...current, count: current.count + 1 });
  };
  const refund = (key: string, at: number): void => {
    const current = open(key, at);
    // Only from the window the try was counted in: one opened since then never held it.
    if (current !== undefined && current.startedAt <= at && current.count > 0) {
      windows.set(key, { ...current, count: current.count - 1 });
    }
  };
  const full = (key: string, at: number): boolean => (open(key, at)?.count ?? 0) >= limits.perWindow;
  const waitSeconds = (key: string, at: number): number => {
    const startedAt = open(key, at)?.startedAt ?? at;
    return Math.max(1, Math.ceil((startedAt + limits.windowMs - at) / MS_PER_SECOND));
  };
  return Object.freeze({ record, refund, full, waitSeconds });
}
