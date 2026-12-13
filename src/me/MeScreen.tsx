// Me (C-15): who the person is in which group, their month (GET /v1/me/days, the calendar month of
// the server's today), the tiles with the server's numbers (tiles.ts), then Your targets and
// Settings. With weight "Only me", its tile (the person's own change since the season's start,
// worked out on the phone: src/weight) sits with the others, and the weight choice under them.
// "What the group sees" and "What Auto knows about me" are later stories' screens: neither is
// drawn. After a failed refresh the month stays under the out-of-date line.

import { useRouter } from 'expo-router';
import Settings from 'lucide-react-native/icons/settings';
import Target from 'lucide-react-native/icons/target';
import { StyleSheet, View } from 'react-native';

import { useBoards } from '../boards/api';
import { routes } from '../navigation/routes';
import { useMe } from '../onboarding/use-me';
import { PLACE_COPY } from '../places/strings';
import { TAB_SCREEN_EDGES } from '../shell/tabs';
import { useTokens } from '../styles/theme';
import { TARGETS_COPY } from '../targets/strings';
import { DayStates } from '../today/DayStates';
import { DAY_STATE_COPY } from '../today/strings';
import { useToday } from '../today/use-today';
import { WhoSees } from '../today/WhoSees';
import { Card, Header, ListRow, OutOfDateNote, Screen, Text } from '../ui';
import { WeightChoice } from '../weight/WeightChoice';
import { WeightTile } from '../weight/WeightTile';
import { useMyDays } from './api';
import { monthCells, monthOf } from './month';
import { MonthCard } from './MonthCard';
import { ME_COPY } from './strings';
import { meTiles, type Tile } from './tiles';

function TileView({ tile }: { readonly tile: Tile }) {
  const { spacing } = useTokens();
  return (
    <Card style={styles.tile} padding="space4">
      <View style={{ gap: spacing.space1 }}>
        <Text variant="title" level={3}>
          {tile.value}
        </Text>
        <Text level={5} weight={600}>
          {tile.label}
        </Text>
        <WhoSees seen={tile.seen} />
      </View>
    </Card>
  );
}

function Month({ today }: { readonly today: string }) {
  const days = useMyDays(monthOf(today));
  if (days.data === undefined) {
    return <DayStates query={days} loading={DAY_STATE_COPY.loadingMonth} />;
  }
  return (
    <>
      {days.isRefetchError ? <OutOfDateNote words={ME_COPY.outOfDate} /> : null}
      <MonthCard today={today} cells={monthCells(today, days.data)} />
    </>
  );
}

function Rows() {
  const router = useRouter();
  const targets = useMe().data?.targets ?? null;
  return (
    <Card padding="space2">
      <ListRow
        title={TARGETS_COPY.row}
        summary={targets === null ? undefined : TARGETS_COPY.rowSummary(targets.sessionsAWeek)}
        icon={Target}
        onPress={() => router.push(routes.yourTargets)}
      />
      <ListRow
        title={ME_COPY.settings}
        summary={ME_COPY.settingsSummary}
        icon={Settings}
        onPress={() => router.push(routes.settings)}
      />
    </Card>
  );
}

export function MeScreen() {
  const { spacing } = useTokens();
  const me = useMe().data;
  const today = useToday();
  const boards = useBoards();
  const tiles = meTiles(today.data, boards.data);
  const seasonStartsOn = today.data?.season.startsOn ?? null;
  return (
    <Screen edges={TAB_SCREEN_EDGES} scroll>
      <Header title={PLACE_COPY.me.label} root />
      <View style={{ gap: spacing.space3, paddingHorizontal: spacing.space4 }}>
        {me?.displayName && me.group ? (
          <Text variant="eyebrow" tone="muted">
            {ME_COPY.who(me.displayName, me.group.name)}
          </Text>
        ) : null}
        {today.data === undefined ? (
          <DayStates query={today} loading={DAY_STATE_COPY.loadingMonth} />
        ) : (
          <Month today={today.data.date} />
        )}
        <View style={[styles.tiles, { gap: spacing.space3 }]}>
          {tiles.map((tile) => (
            <TileView key={tile.key} tile={tile} />
          ))}
          {seasonStartsOn === null ? null : <WeightTile seasonStartsOn={seasonStartsOn} />}
        </View>
        <WeightChoice />
        <Rows />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { flexGrow: 1, flexBasis: '45%' },
});
