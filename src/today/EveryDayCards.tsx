// Today's every-day cards (PRD-002 US-204 to US-207), drawn after the dry question and the week:
// this week's challenge while a season runs, "Training today?" (or tomorrow), and outside a season
// "Something to do", rows to Workouts and Recipes, so Today is full and useful before a season
// starts. Each card draws nothing when it has nothing to say, and the dated ones nothing while
// Today's read is from an earlier day (every-day-cards.ts).

import { useRouter } from 'expo-router';
import CookingPot from 'lucide-react-native/icons/cooking-pot';
import Dumbbell from 'lucide-react-native/icons/dumbbell';

import { BOOK_COPY } from '../book/strings';
import { ChallengeCard } from '../challenge/ChallengeCard';
import { routes } from '../navigation/routes';
import { TrainingCard } from '../plans/TrainingCard';
import { TrainingNowLine } from '../training-now/TrainingNowLine';
import { Card, ListRow } from '../ui';
import { everyDayCardsOf } from './every-day-cards';
import type { Today } from './schemas';

function SomethingToDo() {
  const router = useRouter();
  return (
    <Card header={{ label: BOOK_COPY.somethingToDo }}>
      <ListRow
        title={BOOK_COPY.workouts}
        summary={BOOK_COPY.workoutsLine}
        icon={Dumbbell}
        onPress={() => router.push(routes.workouts)}
      />
      <ListRow
        title={BOOK_COPY.recipes}
        summary={BOOK_COPY.recipesLine}
        icon={CookingPot}
        onPress={() => router.push(routes.recipes)}
      />
    </Card>
  );
}

type EveryDayCardsProps = Readonly<{
  today: Today;
  now: number;
  /** When the phone read this Today from the server. */
  readAt: number;
}>;

export function EveryDayCards({ today, now, readAt }: EveryDayCardsProps) {
  const shown = everyDayCardsOf({ today, nowMs: now, readAtMs: readAt });
  return (
    <>
      {shown.challenge === null ? null : <ChallengeCard challenge={shown.challenge} />}
      {shown.day !== null ? (
        <TrainingCard today={today} day={shown.day} training={shown.trainingNow} now={now} />
      ) : shown.trainingNow.length === 0 ? null : (
        <Card>
          <TrainingNowLine members={shown.trainingNow} />
        </Card>
      )}
      {shown.somethingToDo ? <SomethingToDo /> : null}
    </>
  );
}
