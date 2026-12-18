// Programmes in Workouts (PRD-004 US-411): the ones the person kept, the one followed saying what
// comes next, and the ask for another (five at most: then it says so instead). Nothing is drawn by a
// server without programmes. One that did not load says so in a line, so the workouts under it are
// still there.

import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { routes } from '../navigation/routes';
import { useTokens } from '../styles/theme';
import { Button, Card, ListRow, LoadingState, OutOfDateNote, Section, Text } from '../ui';
import { programmePath } from './programme-path';
import { PROGRAMMES_MOST, type ProgrammeItem } from './schemas';
import { PROGRAMME_COPY } from './strings';
import { useNextSession } from './use-next-session';
import { useProgrammes, useProgrammesOffered } from './use-programmes';
import { sizeWords } from './words';

function Kept({ items }: { readonly items: readonly ProgrammeItem[] }) {
  const router = useRouter();
  const next = useNextSession();
  const summary = (item: ProgrammeItem) =>
    next?.programmeId === item.id
      ? `${sizeWords(item.content)} · ${PROGRAMME_COPY.next(next.workout.title)}`
      : sizeWords(item.content);
  return (
    <Card padding="space2">
      {items.map((item) => (
        <ListRow
          key={item.id}
          title={item.content.title}
          summary={summary(item)}
          onPress={() => router.push(programmePath(item.id))}
        />
      ))}
    </Card>
  );
}

function NotRead({ onRetry }: { readonly onRetry: () => void }) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space2 }}>
      <Text level={4} tone="muted">
        {PROGRAMME_COPY.couldNotRead}
      </Text>
      <Button label={PROGRAMME_COPY.tryAgain} variant="outline" size="sm" onPress={onRetry} />
    </View>
  );
}

export function ProgrammesSection() {
  const router = useRouter();
  const offered = useProgrammesOffered();
  const query = useProgrammes();
  if (!offered) return null;
  const items = query.data;
  return (
    <Section title={PROGRAMME_COPY.section}>
      {query.isRefetchError ? <OutOfDateNote words={PROGRAMME_COPY.outOfDate} /> : null}
      {items === undefined ? (
        query.isError ? (
          <NotRead onRetry={() => void query.refetch()} />
        ) : (
          <LoadingState label={PROGRAMME_COPY.loading} inline />
        )
      ) : items.length === 0 ? (
        <Text level={4} tone="muted">
          {PROGRAMME_COPY.sectionLine}
        </Text>
      ) : (
        <Kept items={items} />
      )}
      {items !== undefined && items.length >= PROGRAMMES_MOST ? (
        <Text level={4} tone="muted">
          {PROGRAMME_COPY.full}
        </Text>
      ) : (
        <Button
          label={PROGRAMME_COPY.ask}
          variant="outline"
          onPress={() => router.push(routes.askProgramme)}
          fullWidth
        />
      )}
    </Section>
  );
}
