// Today's every-day cards (PRD-002 US-204 to US-207), drawn after the dry question and the week:
// this week's challenge while a season runs, "Training today?" (or tomorrow), and outside a season
// "Something to do", rows to Workouts and Recipes, so Today is full and useful before a season
// starts. Each card draws nothing when it has nothing to say.

import { useRouter } from 'expo-router';
import CookingPot from 'lucide-react-native/icons/cooking-pot';
import Dumbbell from 'lucide-react-native/icons/dumbbell';

import { BOOK_COPY } from '../book/strings';
import { ChallengeCard } from '../challenge/ChallengeCard';
import { routes } from '../navigation/routes';
import { checkedInToday, planDay } from '../plans/ask';
import { TrainingCard } from '../plans/TrainingCard';
import { Card, ListRow } from '../ui';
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

export function EveryDayCards({ today, now }: Readonly<{ today: Today; now: number }>) {
  const running = today.season.state === 'running';
  const day = planDay(today.date, now, checkedInToday(today));
  return (
    <>
      {running && today.challenge !== null ? <ChallengeCard challenge={today.challenge} /> : null}
      {day === null ? null : <TrainingCard today={today} day={day} />}
      {running ? null : <SomethingToDo />}
    </>
  );
}
