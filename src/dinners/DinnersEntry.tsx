// "Plan my dinners" on Recipes (PRD-004 US-404): a row to the dinners, saying when Chef is writing
// them, when a draft waits to be read, or how many nights this week has. Not drawn against a server
// without dinners.

import CalendarDays from 'lucide-react-native/icons/calendar-days';
import { useRouter } from 'expo-router';

import { routes } from '../navigation/routes';
import { Card, ListRow } from '../ui';
import { entrySummary } from './card';
import { DINNERS_COPY } from './strings';
import { useDinners, useDinnersOffer } from './use-dinners';
import { useUndecidedWeeks, useDinnersToday, usePlanner } from './use-planner';
import { weeksFrom } from './week';

function Row() {
  const router = useRouter();
  const { state } = usePlanner();
  const { current } = weeksFrom(useDinnersToday());
  const summary = entrySummary({
    writing: state.asking !== null,
    ready: useUndecidedWeeks().length > 0,
    kept: useDinners(current).data,
  });
  return (
    <Card padding="space2">
      <ListRow
        title={DINNERS_COPY.entry}
        summary={summary}
        icon={CalendarDays}
        onPress={() => router.push(routes.dinners)}
      />
    </Card>
  );
}

export function DinnersEntry() {
  const { offered } = useDinnersOffer();
  return offered ? <Row /> : null;
}
