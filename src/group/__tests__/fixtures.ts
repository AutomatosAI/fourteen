// A group as the server answers it (docs/api.md GET /v1/groups/current), for the group tests.

/** A season of one whole month. */
export const JANUARY_2027 = Object.freeze({ startsOn: '2027-01-01', endsOn: '2027-01-31' });

export const INVITE = Object.freeze({
  code: 'K7M2QX',
  link: 'https://fourteen.example.test/j/K7M2QX',
  expiresAt: '2027-01-08T10:00:00.000Z',
});

const member = (memberId: string, displayName: string, role: string, you = false) => ({
  memberId,
  displayName,
  role,
  joinedAt: '2026-12-28T10:00:00.000Z',
  you,
});

export function groupBody(overrides: Record<string, unknown> = {}) {
  return {
    id: 'g-1',
    name: 'January, lads',
    timeZone: 'Europe/Lisbon',
    role: 'owner',
    season: {
      startsOn: '2027-01-01',
      endsOn: '2027-01-31',
      targets: {
        sessions: { value: 65, proposed: true },
        dryDays: { value: 155, proposed: true },
      },
      forfeit: 'Last place buys dinner on 1 February.',
    },
    members: [
      member('m-1', 'Tom', 'owner', true),
      member('m-2', 'Bob', 'member'),
      member('m-3', 'Sean', 'member'),
    ],
    invite: INVITE,
    ...overrides,
  };
}
