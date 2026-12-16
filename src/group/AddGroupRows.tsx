// "Start another group" and "Join with a code" (PRD-003 US-301), in the groups sheet and behind
// Group settings' "Start or join another group": they open the same steps as a first group's
// (Start a group, I have a code), which take a person already in a group. At five groups they are
// not drawn: one plain line says why (switcher.ts addOffer).

import { useRouter } from 'expo-router';
import KeyRound from 'lucide-react-native/icons/key-round';
import UserPlus from 'lucide-react-native/icons/user-plus';

import { routes } from '../navigation/routes';
import { ListRow, Text } from '../ui';
import type { MyGroup } from './on-screen';
import { GROUPS_COPY } from './strings';
import { addOffer } from './switcher';

export type AddGroupRowsProps = Readonly<{
  groups: readonly MyGroup[];
  /** Called before the steps open (a sheet closes itself). */
  onGo?: () => void;
}>;

export function AddGroupRows({ groups, onGo }: AddGroupRowsProps) {
  const router = useRouter();
  const offer = addOffer(groups);
  if (offer.kind === 'full') {
    return (
      <Text level={4} tone="muted">
        {offer.line}
      </Text>
    );
  }
  const go = (href: string) => {
    onGo?.();
    router.push(href);
  };
  return (
    <>
      <ListRow
        title={GROUPS_COPY.startAnother}
        summary={GROUPS_COPY.startAnotherSummary}
        icon={UserPlus}
        onPress={() => go(routes.startGroup)}
      />
      <ListRow
        title={GROUPS_COPY.joinWithCode}
        summary={GROUPS_COPY.joinSummary}
        icon={KeyRound}
        onPress={() => go(routes.join)}
      />
    </>
  );
}
