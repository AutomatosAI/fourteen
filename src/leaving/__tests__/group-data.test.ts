// What the phone holds of the group, family by family (group-data.ts): every query family has a
// rule and a sample here (both typed by the family's name, so a new family fails to compile until
// it is said), each sample is cleared on leaving as its rule says, the book keeps the person's own,
// and a block takes the member's items, plans and cheers off at once.

import { describe, expect, it } from 'vitest';

import { createQueryClient } from '../../api/query-client';
import { KEY_FAMILIES, queryKeys, type KeyFamilyName } from '../../api/query-keys';
import { bookItem, RECIPE } from '../../book/__tests__/fixtures';
import { BookSchema } from '../../book/schemas';
import { checkIn, page } from '../../chat/__tests__/fixtures';
import { PageSchema } from '../../chat/schemas';
import { TodaySchema } from '../../today/schemas';
import { todayBody } from '../../today/__tests__/fixtures';
import { WeekPlanSchema } from '../../week-plan/schemas';
import dinners from '../../../server/contract/group-dinners.json';
import rooms from '../../../server/contract/together.json';
import { GroupDinnersSchema, NO_GROUP_DINNERS } from '../../group-dinners/schemas';
import { RoomNowSchema } from '../../together/schemas';
import { dropGroupData, dropMemberData, GROUP_DATA } from '../group-data';

const SAM = { memberId: 'm-sam', displayName: 'Sam', you: true };
const BOB = { memberId: 'm-bob', displayName: 'Bob', you: false };
const ANA = { memberId: 'm-ana', displayName: 'Ana', you: false };

const BOOK = BookSchema.parse({
  mine: [bookItem('b-1')],
  group: [
    bookItem('b-2', { shared: true, addedBy: BOB, content: RECIPE }),
    bookItem('b-3', { shared: true, addedBy: ANA }),
  ],
});
const TODAY = TodaySchema.parse({
  ...todayBody(),
  plans: {
    today: [{ member: BOB, part: 'evening', type: 'run' }],
    tomorrow: [
      { member: ANA, part: 'morning', type: null },
      { member: BOB, part: 'midday', type: null },
    ],
  },
  trainingNow: [BOB, ANA],
  together: { id: 'r-1', by: BOB, title: 'Full body 20', state: 'waiting' },
  dinnerTonight: { title: 'Tray bake', by: BOB },
});
const CHAT = PageSchema.parse(
  page([{ ...checkIn('e-1', 1), cheers: { count: 3, you: true, by: [SAM, BOB, ANA] } }]),
);

const WEEK_PLAN = WeekPlanSchema.parse({
  week: '2027-01-18',
  days: [{ date: '2027-01-20', part: 'evening', type: 'run' }],
  together: [
    { date: '2027-01-19', members: [{ member: BOB, part: 'morning', type: null }] },
    {
      date: '2027-01-20',
      members: [
        { member: SAM, part: 'evening', type: 'run' },
        { member: BOB, part: 'evening', type: null },
      ],
    },
  ],
});

/** The contract's own examples: Tom opened the room and ticked the onions, Bob added to the list. */
const ROOM = RoomNowSchema.parse({ together: rooms.rooms.going });
const DINNERS = GroupDinnersSchema.parse(dinners.answer);
const TOM_ID = rooms.rooms.going.by.memberId;
const DINNERS_BOB_ID = dinners.answer.list.at(-1)?.addedBy?.memberId ?? '';

/** Each family's key and a sample of what it holds. */
const SAMPLES: Readonly<
  Record<KeyFamilyName, Readonly<{ key: readonly unknown[]; data: unknown }>>
> = {
  me: { key: queryKeys.me(), data: { id: 'me' } },
  memories: { key: queryKeys.memories(), data: { memories: [] } },
  group: { key: queryKeys.group(), data: { id: 'g-1' } },
  invite: { key: queryKeys.invite('K7M2QX'), data: { group: 'g-1' } },
  today: { key: queryKeys.today(), data: TODAY },
  boards: { key: queryKeys.boards(), data: { people: [BOB] } },
  days: { key: queryKeys.days('2027-01-01', '2027-01-31'), data: { days: [] } },
  chat: { key: queryKeys.chat(), data: CHAT },
  sharing: { key: queryKeys.sharing(), data: { checkIns: true } },
  notifications: { key: queryKeys.notifications(), data: { muted: false } },
  blocks: { key: queryKeys.blocks(), data: [] },
  book: { key: queryKeys.book(), data: BOOK },
  bookLibrary: { key: queryKeys.bookLibrary(['list']), data: { recipes: [], workouts: [] } },
  moves: { key: queryKeys.moves(['Goblet squat']), data: [] },
  library: { key: queryKeys.library(['filters']), data: { muscles: [], kit: [] } },
  recipeFigure: {
    key: queryKeys.recipeFigure(['2', '12345:200']),
    data: { kcal: 520, protein: 38 },
  },
  dinners: { key: queryKeys.dinners('2027-01-18'), data: { kind: 'none' } },
  programmes: { key: queryKeys.programmes(), data: [] },
  weekPlan: { key: queryKeys.weekPlan('2027-01-18'), data: WEEK_PLAN },
  league: { key: queryKeys.league(), data: { id: 'l-1', teams: [] } },
  together: { key: queryKeys.together(), data: ROOM },
  groupDinners: { key: queryKeys.groupDinners('2027-02-01'), data: DINNERS },
  recipePicture: { key: queryKeys.recipePicture('0123456789abcdef'), data: 'bytes' },
};

const NAMES = Object.keys(KEY_FAMILIES) as KeyFamilyName[];

function seeded() {
  const queryClient = createQueryClient();
  for (const name of NAMES) queryClient.setQueryData(SAMPLES[name].key, SAMPLES[name].data);
  return queryClient;
}

/** A read of the book under way, answered by hand. */
function slowRead(queryClient: ReturnType<typeof seeded>) {
  let answer: (book: typeof BOOK) => void = () => undefined;
  const read = queryClient
    .fetchQuery({
      queryKey: queryKeys.book(),
      queryFn: () => new Promise<typeof BOOK>((resolve) => (answer = resolve)),
      staleTime: 0,
    })
    .catch(() => undefined);
  return { read, answer: (book: typeof BOOK) => answer(book) };
}

describe('every query family has a rule for the group’s data', () => {
  it('names every family, and no other', () => {
    expect(Object.keys(GROUP_DATA).sort()).toEqual([...NAMES].sort());
    expect(Object.keys(SAMPLES).sort()).toEqual([...NAMES].sort());
  });
});

describe('leaving, a removal or a change of group', () => {
  it('clears every family as its rule says, the book keeping only the person’s own', async () => {
    const queryClient = seeded();
    await dropGroupData(queryClient);
    for (const name of NAMES) {
      const now = queryClient.getQueryData(SAMPLES[name].key);
      const { leave } = GROUP_DATA[name];
      if (leave === 'remove') expect(now, name).toBeUndefined();
      if (leave === 'keep') expect(now, name).toEqual(SAMPLES[name].data);
    }
    expect(queryClient.getQueryData(queryKeys.book())).toEqual({ mine: BOOK.mine, group: [] });
  });

  it('lets no read asked for before put the group’s part of the book back', async () => {
    const queryClient = seeded();
    const { read, answer } = slowRead(queryClient);
    await dropGroupData(queryClient);
    answer(BOOK);
    await read;
    expect(queryClient.getQueryData(queryKeys.book())).toEqual({ mine: BOOK.mine, group: [] });
    expect(queryClient.getQueryState(queryKeys.book())?.isInvalidated).toBe(true);
  });

  it('holds the group’s data only where the rule removes it or keeps the person’s own', () => {
    const groupish: readonly KeyFamilyName[] = [
      'group',
      'invite',
      'today',
      'boards',
      'chat',
      'book',
      'weekPlan',
      'league',
      'together',
      'groupDinners',
    ];
    for (const name of groupish) expect(GROUP_DATA[name].leave, name).not.toBe('keep');
  });

  // PRD-003 US-301: a change of group is now a group lost (no-longer-in.ts watchGroups, pinned in
  // wiring.test.ts); one group's data goes by its id (below).
});

// PRD-003 US-301: leaving one of several groups takes that group's keys off the phone, whole, and
// no other group's.
describe('leaving one of several groups', () => {
  const ONE = 'g-1';
  const OTHER = 'g-2';
  const keysOf = (groupId: string) => [
    queryKeys.group(groupId),
    queryKeys.today(groupId),
    queryKeys.boards(groupId),
    queryKeys.days('2027-01-01', '2027-01-31', groupId),
    queryKeys.chat(groupId),
    queryKeys.sharing(groupId),
    queryKeys.notifications(groupId),
    queryKeys.blocks(groupId),
    queryKeys.book(groupId),
    queryKeys.weekPlan('2027-01-18', groupId),
    queryKeys.together(groupId),
    queryKeys.groupDinners('2027-02-01', groupId),
  ];

  function twoGroups() {
    const queryClient = createQueryClient();
    for (const key of [...keysOf(ONE), ...keysOf(OTHER)]) queryClient.setQueryData(key, { key });
    queryClient.setQueryData(queryKeys.me(), { id: 'me' });
    queryClient.setQueryData(queryKeys.memories(), { memories: [] });
    queryClient.setQueryData(queryKeys.invite('K7M2QX'), { group: ONE });
    return queryClient;
  }

  it('removes every key of that group, and keeps the other group’s and the person’s', async () => {
    const queryClient = twoGroups();
    await dropGroupData(queryClient, ONE);
    for (const key of keysOf(ONE))
      expect(queryClient.getQueryData(key), String(key)).toBeUndefined();
    for (const key of keysOf(OTHER))
      expect(queryClient.getQueryData(key), String(key)).toEqual({ key });
    expect(queryClient.getQueryData(queryKeys.me())).toEqual({ id: 'me' });
    expect(queryClient.getQueryData(queryKeys.memories())).toEqual({ memories: [] });
    expect(queryClient.getQueryData(queryKeys.invite('K7M2QX'))).toBeUndefined();
  });

  it('lets no read of that group asked for before put it back', async () => {
    const queryClient = twoGroups();
    let answer: (value: unknown) => void = () => undefined;
    const read = queryClient
      .fetchQuery({
        queryKey: queryKeys.today(ONE),
        queryFn: () => new Promise((resolve) => (answer = resolve)),
        staleTime: 0,
      })
      .catch(() => undefined);
    await dropGroupData(queryClient, ONE);
    answer({ late: true });
    await read;
    expect(queryClient.getQueryData(queryKeys.today(ONE))).toBeUndefined();
  });
});

describe('a block', () => {
  it('takes the member’s items and plans off what the phone holds', async () => {
    const queryClient = seeded();
    await dropMemberData(queryClient, BOB.memberId);
    const book = queryClient.getQueryData<typeof BOOK>(queryKeys.book());
    expect(book?.mine).toEqual(BOOK.mine);
    expect(book?.group.map((item) => item.id)).toEqual(['b-3']);
    const today = queryClient.getQueryData<typeof TODAY>(queryKeys.today());
    expect(today?.plans.today).toEqual([]);
    expect(today?.plans.tomorrow.map((plan) => plan.member.memberId)).toEqual(['m-ana']);
    expect(today?.trainingNow).toEqual([ANA]);
    expect(today?.together).toBeNull();
    expect(today?.dinnerTonight).toBeNull();
  });

  it('takes the member’s cheers off the chat’s lines', async () => {
    const queryClient = seeded();
    await dropMemberData(queryClient, BOB.memberId);
    const chat = queryClient.getQueryData<typeof CHAT>(queryKeys.chat());
    const line = chat?.items[0];
    expect(line?.kind === 'event' ? line.cheers : null).toEqual({
      count: 2,
      you: true,
      by: [SAM, ANA],
    });
  });

  it('takes the member out of the group’s week, and a day only they were in with them', async () => {
    const queryClient = seeded();
    await dropMemberData(queryClient, BOB.memberId);
    const week = queryClient.getQueryData<typeof WEEK_PLAN>(queryKeys.weekPlan('2027-01-18'));
    expect(week?.days).toEqual(WEEK_PLAN.days);
    expect(week?.together.map((day) => day.date)).toEqual(['2027-01-20']);
    expect(week?.together[0]?.members.map(({ member }) => member.memberId)).toEqual(['m-sam']);
  });

  it('takes the member out of the room, and their opening of it, and leaves the rest training', async () => {
    const queryClient = seeded();
    await dropMemberData(queryClient, TOM_ID);
    const room = queryClient.getQueryData<typeof ROOM>(queryKeys.together())?.together;
    expect(room?.by).toBeNull();
    expect(room?.people).toEqual(
      ROOM.together?.people.filter(({ member }) => member.memberId !== TOM_ID),
    );
  });

  it('takes what the member added off the list, and their name off a tick', async () => {
    if (DINNERS.kind !== 'shared') throw new Error('not read');
    const listAfter = async (memberId: string) => {
      const queryClient = seeded();
      await dropMemberData(queryClient, memberId);
      const now = queryClient.getQueryData<typeof DINNERS>(SAMPLES.groupDinners.key);
      return now?.kind === 'shared' ? now.list : [];
    };
    const [onions, ...others] = DINNERS.list;
    expect(await listAfter(TOM_ID)).toEqual([
      { ...onions, ticked: { ...onions?.ticked, member: null } },
      ...others,
    ]);
    expect(await listAfter(DINNERS_BOB_ID)).toEqual(DINNERS.list.slice(0, -1));
  });

  it('takes the group’s dinners off whole when the member shared them', async () => {
    const queryClient = seeded();
    await dropMemberData(queryClient, dinners.answer.by.memberId);
    expect(queryClient.getQueryData(SAMPLES.groupDinners.key)).toEqual(NO_GROUP_DINNERS);
  });

  it('lets no read asked for before put the member’s items back', async () => {
    const queryClient = seeded();
    const { read, answer } = slowRead(queryClient);
    await dropMemberData(queryClient, BOB.memberId);
    answer(BOOK);
    await read;
    const book = queryClient.getQueryData<typeof BOOK>(queryKeys.book());
    expect(book?.group.map((item) => item.id)).toEqual(['b-3']);
  });

  it('leaves every family with no rule for a block as it was', async () => {
    const queryClient = seeded();
    await dropMemberData(queryClient, BOB.memberId);
    for (const name of NAMES.filter((each) => GROUP_DATA[each].block === null)) {
      expect(queryClient.getQueryData(SAMPLES[name].key), name).toEqual(SAMPLES[name].data);
    }
  });

  it('changes nothing for a family the phone does not hold', async () => {
    const queryClient = createQueryClient();
    await dropMemberData(queryClient, BOB.memberId);
    expect(queryClient.getQueryData(queryKeys.book())).toBeUndefined();
  });
});
