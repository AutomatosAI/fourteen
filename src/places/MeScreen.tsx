// Me's root screen: empty for now (Wave 0), with the one row that opens Settings, where Sign out,
// privacy and legal, and About live (app standard 8.4).

import { useRouter } from 'expo-router';
import Settings from 'lucide-react-native/icons/settings';

import { routes } from '../navigation/routes';
import { ListRow } from '../ui';
import { PlaceScreen } from './PlaceScreen';
import { ME_COPY } from './strings';

export function MeScreen() {
  const router = useRouter();
  return (
    <PlaceScreen place="me">
      <ListRow
        title={ME_COPY.settings}
        summary={ME_COPY.settingsSummary}
        icon={Settings}
        onPress={() => router.push(routes.settings)}
      />
    </PlaceScreen>
  );
}
