// The group's one list (PRD-009 US-904), drawn as the person's own is (src/dinners/ShoppingList.tsx)
// from the server's `list`, never from the dinners' shopping: a card an aisle, a tall row a thing,
// with the initial of who ticked it. A tick shows at once and is kept until the server has it
// (outbox.ts). The first tick or added thing asks for the wording that names them.

import X from 'lucide-react-native/icons/x';
import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { userMessage } from '../api/errors';
import { MoreFirstSheet, useMoreFirst } from '../consent/MoreFirst';
import { SHARED_WORDING } from '../consent/late-wordings';
import { itemWords } from '../dinners/content';
import { TickRow } from '../dinners/ShoppingList';
import { SHOPPING_COPY } from '../dinners/strings';
import type { MemberRef } from '../group/member-ref';
import { Initials } from '../group/Initials';
import { useGroup } from '../group/use-group';
import { useGroupClient, useMyGroups } from '../group/use-on-screen';
import { useTokens } from '../styles/theme';
import { Card, IconButton, Text, useAnnounce, useToast } from '../ui';
import { AddThing } from './AddThing';
import { overlaid } from './outbox';
import type { ListItem } from './schemas';
import { GROUP_DINNERS_WORDING_COPY, GROUP_LIST_COPY } from './strings';
import { useTakeOff } from './use-list-changes';
import { useListTicks, type ListTicks } from './use-ticks';
import { aislesOf, mayTakeOff, rowLabel, tickedIn, type Standing } from './view';

/** The room a row's words keep at the usual text size before the take-off key moves under them. */
const WORDS_LEAST = 180;

/** The person as a tick names them, before the server has said so. */
function useYou(): MemberRef | null {
  const you = useGroup().data?.members.find((member) => member.you);
  return you ? { memberId: you.memberId, displayName: you.displayName, you: true } : null;
}

type RowProps = Readonly<{
  item: ListItem;
  waiting: boolean;
  /** It has waited past a send: said on the row, so nobody thinks the others see it. */
  unsent: boolean;
  onToggle: () => void;
  /** null when the person may not take it off. */
  onTakeOff: (() => void) | null;
}>;

function Row({ item, waiting, unsent, onToggle, onTakeOff }: RowProps) {
  const { spacing } = useTokens();
  const { fontScale } = useWindowDimensions();
  const member = item.ticked?.member ?? null;
  // on a narrow phone at a large text size the key to take it off goes under the words
  const words = { flexBasis: WORDS_LEAST * Math.max(fontScale, 1) };
  return (
    <View style={[styles.row, { columnGap: spacing.space2 }]}>
      <View style={[styles.grow, words]}>
        <TickRow
          item={{ words: itemWords(item) }}
          ticked={item.ticked !== null}
          label={rowLabel(item, waiting)}
          note={waiting && unsent ? GROUP_LIST_COPY.waitingWord : null}
          onPress={onToggle}
          trailing={member === null ? null : <Initials names={[member.displayName]} />}
        />
      </View>
      {onTakeOff === null ? null : (
        <IconButton
          icon={X}
          accessibilityLabel={GROUP_LIST_COPY.takeOff(itemWords(item))}
          variant="ghost"
          onPress={onTakeOff}
        />
      )}
    </View>
  );
}

type AislesProps = Readonly<{
  week: string;
  list: readonly ListItem[];
  ticks: ListTicks;
  unsent: boolean;
  standing: Standing;
  first: (run: () => void) => void;
}>;

function Aisles({ week, list, ticks, unsent, standing, first }: AislesProps) {
  const toast = useToast();
  const takeOff = useTakeOff(week);
  const remove = (item: ListItem) =>
    takeOff.mutate(item.id, {
      onSuccess: () => toast.show(GROUP_LIST_COPY.takenOff),
      onError: (error) => toast.show(userMessage(error)),
    });
  return aislesOf(list).map(({ aisle, items }) => (
    <Card key={aisle} padding="space4" header={{ label: SHOPPING_COPY.aisles[aisle] }}>
      {items.map((item) => (
        <Row
          key={item.id}
          item={item}
          waiting={ticks.waiting.has(item.id)}
          unsent={unsent}
          onToggle={() => first(() => ticks.toggle(item))}
          onTakeOff={mayTakeOff(item, standing) ? () => remove(item) : null}
        />
      ))}
    </Card>
  ));
}

export type GroupListProps = Readonly<{
  week: string;
  items: readonly ListItem[];
  /** The person shared these dinners. */
  shared: boolean;
  /** When the server last answered, and whether a read since has failed. */
  freshAt: number;
  stale: boolean;
}>;

export function GroupList({ week, items, shared, freshAt, stale }: GroupListProps) {
  const { spacing } = useTokens();
  const { groupId } = useGroupClient();
  const { onScreen } = useMyGroups();
  const ticks = useListTicks(groupId, week, freshAt);
  const more = useMoreFirst(SHARED_WORDING);
  const list = overlaid(items, ticks.waiting, useYou());
  const count = SHOPPING_COPY.count(tickedIn(list), list.length);
  const unsent = ticks.waiting.size > 0 && (stale || ticks.ended === 'kept');
  const { ended, flush } = ticks;
  const { ask } = more;
  // the server wants the wording before it takes what waits: asked for, then sent
  useEffect(() => {
    if (ended === 'consent') ask(flush);
  }, [ended, ask, flush]);
  useAnnounce(count, true, { changesOnly: true });
  useAnnounce(GROUP_LIST_COPY.waitingNote, unsent);
  return (
    <View style={{ gap: spacing.space4 }}>
      <View style={{ gap: spacing.space1 }}>
        <Text variant="title" level={5} accessibilityLiveRegion="polite">
          {count}
        </Text>
        <Text level={5} tone="muted">
          {GROUP_LIST_COPY.hint(onScreen?.name ?? '')}
        </Text>
        {unsent ? (
          <Text level={5} accessibilityLiveRegion="polite">
            {GROUP_LIST_COPY.waitingNote}
          </Text>
        ) : null}
      </View>
      <Aisles
        week={week}
        list={list}
        ticks={ticks}
        unsent={unsent}
        standing={{ shared, owner: onScreen?.role === 'owner' }}
        first={more.first}
      />
      <AddThing week={week} />
      <MoreFirstSheet more={more} words={GROUP_DINNERS_WORDING_COPY} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end' },
  grow: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
});
