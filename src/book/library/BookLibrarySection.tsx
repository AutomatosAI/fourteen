// The library on Workouts and on Recipes (PRD-007), last on the page: what Trainer or Chef wrote once
// for everyone and the ones that come with the app, to scroll without asking a coach. Recipes are in a
// card for each meal and workouts in one for each kit; pills narrow them (a meal; a focus and a kit).
// The coach's AI caption is over the list, and a row of the app's own says so (FR-14). A recipe's row
// has its calories and protein a portion while "Show calories on recipes" is on, and the foods' credit
// is under the list, as their licence asks. While the list loads or fails the section says so, with
// Try again, and the rest of the page is still there. A row opens the item's page (../ItemScreen.tsx).

import { useState } from 'react';
import { View } from 'react-native';

import { COACH_NAME } from '../../coaches/strings';
import { useListRouter } from '../../layout/list-router';
import { FIGURES_COPY } from '../../recipe-figures/strings';
import { useShowFigures } from '../../recipe-figures/use-figures';
import { useTokens } from '../../styles/theme';
import { Button, Card, FilterRow, LoadingState, Section, SectionNote, Text } from '../../ui';
import type { ContentKind } from '../content';
import { itemPath } from '../item-path';
import { PictureRow } from '../pictures/PictureRow';
import { listNote } from '../pictures/stand';
import { ASK_COPY, BOOK_COPY } from '../strings';
import {
  coursesIn,
  focusesIn,
  kitsIn,
  recipeShelves,
  stillOffered,
  workoutShelves,
  type Shelf,
  type WorkoutPicks,
} from './list';
import type { Course, RecipeRow, WorkoutRow } from './schemas';
import { BOOK_LIBRARY_COPY as COPY } from './strings';
import { useBookLibrary } from './use-book-library';

type Writer = 'trainer' | 'chef';

/** The coach's AI caption over what it wrote. */
function WrittenBy({ coach }: { readonly coach: Writer }) {
  return (
    <Text level={5} tone="subtle">
      {BOOK_COPY.writtenByAi(COACH_NAME[coach])}
    </Text>
  );
}

/** The cards of rows; one line when the filters leave none. */
function Shelves({ shelves, coach }: Readonly<{ shelves: readonly Shelf[]; coach: Writer }>) {
  const router = useListRouter();
  if (shelves.length === 0) {
    return (
      <Text level={4} tone="muted">
        {COPY.none(COACH_NAME[coach])}
      </Text>
    );
  }
  const note = listNote(
    coach === 'chef' ? 'recipe' : 'workout',
    shelves.flatMap((shelf) => shelf.rows.map((row) => row.stand)),
  );
  return (
    <>
      {shelves.map((shelf) => (
        <Card
          key={shelf.label}
          header={{ label: shelf.label, value: String(shelf.rows.length) }}
          padding="space2"
        >
          {shelf.rows.map((row) => (
            <PictureRow
              key={row.id}
              title={row.title}
              summary={row.summary}
              stand={row.stand}
              onPress={() => router.push(itemPath(row.id))}
              current={router.marks(itemPath(row.id))}
            />
          ))}
        </Card>
      ))}
      {note === null ? null : <SectionNote>{note}</SectionNote>}
    </>
  );
}

function Recipes({ rows }: { readonly rows: readonly RecipeRow[] }) {
  const { spacing } = useTokens();
  const figures = useShowFigures();
  const [picked, setPicked] = useState<Course | null>(null);
  const courses = coursesIn(rows);
  const course = stillOffered(picked, courses);
  return (
    <View style={{ gap: spacing.space3 }}>
      <WrittenBy coach="chef" />
      <FilterRow
        title={COPY.course}
        any={COPY.any}
        options={courses}
        words={(each) => COPY.courses[each]}
        value={course}
        onChange={setPicked}
      />
      <Shelves shelves={recipeShelves(rows, course, figures)} coach="chef" />
      {figures ? <SectionNote>{FIGURES_COPY.underList}</SectionNote> : null}
    </View>
  );
}

const ANY: WorkoutPicks = Object.freeze({ focus: null, kit: null });

function Workouts({ rows }: { readonly rows: readonly WorkoutRow[] }) {
  const { spacing } = useTokens();
  const [picked, setPicked] = useState(ANY);
  const focuses = focusesIn(rows);
  const kits = kitsIn(rows);
  const picks: WorkoutPicks = {
    focus: stillOffered(picked.focus, focuses),
    kit: stillOffered(picked.kit, kits),
  };
  return (
    <View style={{ gap: spacing.space3 }}>
      <WrittenBy coach="trainer" />
      <FilterRow
        title={ASK_COPY.focus}
        any={COPY.any}
        options={focuses}
        words={(each) => ASK_COPY.focuses[each]}
        value={picks.focus}
        onChange={(focus) => setPicked({ ...picks, focus })}
      />
      <FilterRow
        title={ASK_COPY.kit}
        any={COPY.any}
        options={kits}
        words={(each) => ASK_COPY.kits[each]}
        value={picks.kit}
        onChange={(kit) => setPicked({ ...picks, kit })}
      />
      <Shelves shelves={workoutShelves(rows, picks)} coach="trainer" />
    </View>
  );
}

function NotRead({ onRetry }: { readonly onRetry: () => void }) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space2 }}>
      <Text level={4} tone="muted">
        {COPY.couldNotRead}
      </Text>
      <Button label={COPY.tryAgain} variant="outline" size="sm" onPress={onRetry} />
    </View>
  );
}

export function BookLibrarySection({ kind }: { readonly kind: ContentKind }) {
  const library = useBookLibrary();
  return (
    <Section title={COPY.title(kind)}>
      {library.data === undefined ? (
        library.isError ? (
          <NotRead onRetry={() => void library.refetch()} />
        ) : (
          <LoadingState label={COPY.loading} inline />
        )
      ) : kind === 'workout' ? (
        <Workouts rows={library.data.workouts} />
      ) : (
        <Recipes rows={library.data.recipes} />
      )}
    </Section>
  );
}
