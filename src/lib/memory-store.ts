// A value held in memory that React screens read with useSyncExternalStore: each change makes a new
// frozen value (never edited in place) and tells every listener. For state of one launch that
// lives apart from any screen (a coach's reply streaming, the group posts in flight). Pure.

export type MemoryStore<T> = Readonly<{
  get: () => T;
  update: (change: (current: T) => T) => void;
  subscribe: (listener: () => void) => () => void;
}>;

export function memoryStore<T>(initial: T): MemoryStore<T> {
  let value: T = Object.freeze(initial);
  const listeners = new Set<() => void>();
  return Object.freeze({
    get: () => value,
    update: (change: (current: T) => T) => {
      value = Object.freeze(change(value));
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  });
}
