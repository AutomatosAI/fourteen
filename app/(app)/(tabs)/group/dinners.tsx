// A group's dinners (routes.groupDinners, PRD-009 US-904), on Group's stack. The screen only wires;
// it is src/group-dinners/GroupDinnersScreen.tsx.
import { useLocalSearchParams } from 'expo-router';

import { nightParam, weekParam } from '../../../../src/dinners/week';
import { GroupDinnersScreen } from '../../../../src/group-dinners/GroupDinnersScreen';

export default function GroupDinners() {
  const params = useLocalSearchParams();
  return <GroupDinnersScreen week={weekParam(params)} night={nightParam(params)} />;
}
