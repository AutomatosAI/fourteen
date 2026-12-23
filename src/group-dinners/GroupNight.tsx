// One night of the group's dinners: the drawn plate of a recipe with no picture, the recipe laid out as any recipe is (the allergy line, what it
// needs, the method), saved to the person's own book as any is, and reported with the week's.

import { View } from 'react-native';

import { ContentView } from '../book/ContentView';
import { RecipeHero } from '../book/pictures/RecipeHero';
import { BOOK_COPY } from '../book/strings';
import { COACH_NAME } from '../coaches/strings';
import { SaveToBook } from '../dinners/DinnerScreen';
import { dinnerOn, type Night } from '../dinners/content';
import { DINNERS_COPY } from '../dinners/strings';
import { nightName } from '../dinners/week';
import { useGoBack } from '../navigation/use-go-back';
import { useTokens } from '../styles/theme';
import { DayStates } from '../today/DayStates';
import { EmptyState, Header, Screen, Text } from '../ui';
import { groupDinnersPath } from './paths';
import { ReportDinners } from './ReportDinners';
import type { GroupDinners } from './schemas';
import { GROUP_WEEK_COPY } from './strings';
import { useGroupDinners } from './use-group-dinners';

type Shared = Extract<GroupDinners, { kind: 'shared' }>;

function Recipe({ dinners, night }: Readonly<{ dinners: Shared; night: Night }>) {
  const { spacing } = useTokens();
  const back = useGoBack(groupDinnersPath(dinners.week));
  const dinner = dinnerOn(dinners.content, night);
  if (dinner === null) {
    return (
      <EmptyState
        title={GROUP_WEEK_COPY.notFound}
        action={{ label: GROUP_WEEK_COPY.back, onPress: back }}
      />
    );
  }
  const { recipe, leftoversFrom } = dinner;
  return (
    <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
      <RecipeHero picture={null} />
      <View style={{ gap: spacing.space1 }}>
        <Text variant="eyebrow" tone="muted">
          {nightName(dinners.week, night)}
        </Text>
        <Text variant="title" level={2} accessibilityRole="header">
          {recipe.title}
        </Text>
        {dinners.writer === 'chef' ? (
          <Text level={5} tone="subtle">
            {BOOK_COPY.writtenByAi(COACH_NAME.chef)}
          </Text>
        ) : null}
        {leftoversFrom === null ? null : (
          <Text level={4}>{DINNERS_COPY.leftovers(nightName(dinners.week, leftoversFrom))}</Text>
        )}
      </View>
      <ContentView content={recipe} />
      <SaveToBook recipe={recipe} />
      {dinners.by.you ? null : <ReportDinners dinnersId={dinners.id} />}
    </View>
  );
}

export function GroupNight({ week, night }: Readonly<{ week: string; night: Night }>) {
  const query = useGroupDinners(week);
  const back = useGoBack(groupDinnersPath(week));
  const dinners = query.data;
  const title = dinners?.kind === 'shared' ? dinnerOn(dinners.content, night)?.recipe.title : '';
  return (
    <Screen scroll>
      <Header title={title ?? ''} backFallback={groupDinnersPath(week)} />
      {dinners === undefined ? (
        <DayStates query={query} loading={GROUP_WEEK_COPY.loading} />
      ) : dinners.kind === 'shared' ? (
        <Recipe dinners={dinners} night={night} />
      ) : (
        <EmptyState
          title={GROUP_WEEK_COPY.notFound}
          action={{ label: GROUP_WEEK_COPY.back, onPress: back }}
        />
      )}
    </Screen>
  );
}
