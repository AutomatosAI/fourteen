// The Group place (C-10's header, while the chat is not built): the group's name, who is in it,
// and the way into Group settings. A person in no group is taken to start or join by the gate; if
// the group goes while the place is open, it says so and offers the way. After a failed refresh
// the group stays on screen under the out-of-date line.

import { useRouter } from 'expo-router';
import Settings from 'lucide-react-native/icons/settings';
import { View } from 'react-native';

import { routes } from '../navigation/routes';
import { PLACE_COPY } from '../places/strings';
import { TAB_SCREEN_EDGES } from '../shell/tabs';
import { useTokens } from '../styles/theme';
import { Card, Header, ListRow, OutOfDateNote, Screen, Text } from '../ui';
import { GroupStates } from './GroupStates';
import type { Group } from './schemas';
import { GROUP_PLACE_COPY } from './strings';
import { useGroup } from './use-group';

const NAME_LEVEL = 2;
const LINE_LEVEL = 2;

function GroupCard({ group }: { readonly group: Group }) {
  const router = useRouter();
  const { spacing } = useTokens();
  return (
    <Card>
      <View style={{ gap: spacing.space3 }}>
        <View style={{ gap: spacing.space1 }}>
          <Text variant="title" level={NAME_LEVEL} accessibilityRole="header">
            {group.name}
          </Text>
          <Text level={LINE_LEVEL} tone="muted">
            {GROUP_PLACE_COPY.people(group.members.length)}
          </Text>
        </View>
        <ListRow
          title={GROUP_PLACE_COPY.settings}
          summary={GROUP_PLACE_COPY.settingsSummary}
          icon={Settings}
          onPress={() => router.push(routes.groupSettings)}
        />
      </View>
    </Card>
  );
}

export function GroupPlaceScreen() {
  const query = useGroup();
  const { spacing } = useTokens();
  return (
    <Screen edges={TAB_SCREEN_EDGES} scroll>
      <Header title={PLACE_COPY.group.label} root />
      {query.data === undefined ? (
        <GroupStates query={query} />
      ) : (
        <View style={{ gap: spacing.space3 }}>
          {query.isRefetchError ? <OutOfDateNote words={GROUP_PLACE_COPY.outOfDate} /> : null}
          <GroupCard group={query.data} />
        </View>
      )}
    </Screen>
  );
}
