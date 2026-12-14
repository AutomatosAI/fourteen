// The group chat's answers as the contract writes them (docs/api.md, The group chat), for the chat
// tests: members, messages, event lines and a page. Nothing here is a real person.

export const BOB = Object.freeze({ memberId: 'm-bob', displayName: 'Bob', you: false });
export const SAM = Object.freeze({ memberId: 'm-sam', displayName: 'Sam', you: true });

export const at = (minute: number) => new Date(Date.UTC(2027, 0, 17, 9, minute)).toISOString();

export function message(id: string, minute: number, overrides: Record<string, unknown> = {}) {
  return {
    kind: 'message',
    id,
    author: { type: 'member', ...BOB },
    text: `Message ${id}.`,
    removed: false,
    failed: false,
    mentions: [],
    replyTo: null,
    createdAt: at(minute),
    ...overrides,
  };
}

export function coachMessage(id: string, minute: number, text: string | null, failed = false) {
  return message(id, minute, {
    author: { type: 'coach', coach: 'trainer', ai: true },
    text,
    failed,
  });
}

export function event<D>(id: string, minute: number, type: string, data: D) {
  return { kind: 'event', id, type, data, createdAt: at(minute) };
}

export const checkIn = (id: string, minute: number, source: 'health' | 'manual' = 'health') =>
  event(id, minute, 'check_in', { member: BOB, type: 'strength', minutes: 52, source });

export const ROUND_UP_DATA = Object.freeze({
  week: { number: 2, startsOn: '2027-01-11', endsOn: '2027-01-17' },
  people: [
    {
      member: SAM,
      rank: 1,
      score: 13,
      outOf: 14,
      sessions: 4,
      dryDays: 7,
      holdsCrown: true,
      mostImproved: null,
      metTarget: true,
    },
    {
      member: BOB,
      rank: 2,
      score: 12,
      outOf: 14,
      sessions: 3,
      dryDays: 6,
      holdsCrown: false,
      mostImproved: { up: 3 },
      metTarget: true,
    },
  ],
  bars: {
    sessions: { done: 7, target: 6, onCourse: true },
    dryDays: { done: 13, target: 14, onCourse: false },
  },
});

export function page(items: readonly unknown[], overrides: Record<string, unknown> = {}) {
  return { items, before: 'b-1', after: 'a-1', more: false, messages: 'ok', ...overrides };
}
