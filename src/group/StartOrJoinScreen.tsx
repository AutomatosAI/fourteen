// Start or join (C-05): the person is in no group, so the five places wait behind this choice.
// Start a group opens the three steps; I have a code opens Join. Nothing is behind it: no Back.
// After a removal (or the group gone), one plain line first: "You're no longer in {group}."
// (src/leaving/use-no-longer-in.ts).

import { useRouter } from 'expo-router';
import KeyRound from 'lucide-react-native/icons/key-round';
import UserPlus from 'lucide-react-native/icons/user-plus';

import { routes } from '../navigation/routes';
import { FlowScreen } from '../onboarding/FlowScreen';
import { LEAVING_COPY } from '../leaving/strings';
import { useNoLongerIn } from '../leaving/use-no-longer-in';
import { Card, ListRow, Text, useAnnounce } from '../ui';
import { START_OR_JOIN_COPY } from './strings';

export function StartOrJoinScreen() {
  const router = useRouter();
  const gone = useNoLongerIn();
  useAnnounce(gone === null ? null : LEAVING_COPY.noLongerIn(gone));
  return (
    <FlowScreen title={START_OR_JOIN_COPY.title} lead={START_OR_JOIN_COPY.lead} back={false}>
      {gone === null ? null : (
        <Text level={3} weight={600} accessibilityLiveRegion="polite">
          {LEAVING_COPY.noLongerIn(gone)}
        </Text>
      )}
      <Card padding="space2">
        <ListRow
          title={START_OR_JOIN_COPY.start}
          summary={START_OR_JOIN_COPY.startSummary}
          icon={UserPlus}
          onPress={() => router.push(routes.startGroup)}
        />
        <ListRow
          title={START_OR_JOIN_COPY.join}
          summary={START_OR_JOIN_COPY.joinSummary}
          icon={KeyRound}
          onPress={() => router.push(routes.join)}
        />
      </Card>
    </FlowScreen>
  );
}
