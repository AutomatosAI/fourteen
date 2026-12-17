// Group settings' league row (PRD-004 US-408): the league the group plays and where it stands, or,
// for the owner of a group in none, the way into one. It opens the League view on Boards, where
// everything about a league is. A member of a group in no league has nothing to open, and a server
// before leagues draws nothing.

import Trophy from 'lucide-react-native/icons/trophy';
import { useRouter } from 'expo-router';

import { routes } from '../navigation/routes';
import { Card, ListRow } from '../ui';
import { leagueParams } from './params';
import { LEAGUE_OWNER_COPY } from './strings';
import { useLeague } from './use-league';
import { stateLine } from './view';

export function LeagueSettingsCard({ owner }: { readonly owner: boolean }) {
  const router = useRouter();
  const { query, offered } = useLeague();
  const league = query.data;
  if (!offered || league === undefined || (league === null && !owner)) return null;
  return (
    <Card header={{ label: LEAGUE_OWNER_COPY.settingsCard }} padding="space2">
      <ListRow
        icon={Trophy}
        title={league?.name ?? LEAGUE_OWNER_COPY.settingsNone}
        summary={league === null ? LEAGUE_OWNER_COPY.settingsNoneNote : stateLine(league)}
        accessibilityHint={LEAGUE_OWNER_COPY.settingsOpen}
        onPress={() =>
          router.navigate({ pathname: routes.boards, params: leagueParams(String(Date.now())) })
        }
      />
    </Card>
  );
}
