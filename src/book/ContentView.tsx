// A workout or a recipe laid out to read (PRD-002 US-204, US-205): the same for a draft, an item
// in the book and one in the library. A workout: how long, the kit, then each part with
// its rounds and moves (MoveRow.tsx: how to do each, where there is a picture or steps). A recipe: how long and how many
// it serves, its figure a portion when it has one (src/recipe-figures, PRD-005 US-507), the allergy
// line every recipe carries, what it needs (ticked as you go: on this
// screen only, never kept) and the steps. Only screened words reach here (schemas.ts, api.ts).

import Check from 'lucide-react-native/icons/check';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { MoveHelp } from '../moves/schemas';
import { MOVES_COPY } from '../moves/strings';
import { useMoveHelp } from '../moves/use-moves';
import { FigureLine } from '../recipe-figures/FigureLine';
import { useTokens } from '../styles/theme';
import { Card, SectionNote, Text } from '../ui';
import { ICON_STROKE, MIN_TOUCH } from '../ui/paint';
import type { Content, Part, Recipe, Workout } from './content';
import { MoveRow } from './MoveRow';
import { BOOK_COPY, ITEM_COPY } from './strings';

const BOX = 24;
const TICK = 16;

type FindHelp = (name: string) => MoveHelp | null;

function PartCard({ part, helpFor }: Readonly<{ part: Part; helpFor: FindHelp }>) {
  const { spacing } = useTokens();
  return (
    <Card header={{ label: ITEM_COPY.parts[part.part], value: ITEM_COPY.rounds(part.rounds) }}>
      <View style={{ gap: spacing.space4 }}>
        {part.moves.map((move, index) => (
          <MoveRow
            key={`${move.name}-${index}`}
            move={move}
            number={index + 1}
            help={helpFor(move.name)}
          />
        ))}
      </View>
    </Card>
  );
}

const hasPictures = (workout: Workout, helpFor: FindHelp): boolean =>
  workout.parts.some((part) => part.moves.some((move) => helpFor(move.name)?.picture != null));

function WorkoutView({ workout }: { readonly workout: Workout }) {
  const { spacing } = useTokens();
  const helpFor = useMoveHelp(workout);
  const kit =
    workout.kit.length === 0 ? ITEM_COPY.noKit : ITEM_COPY.kitNeeded(workout.kit.join(', '));
  return (
    <View style={{ gap: spacing.space3 }}>
      <Text level={4} tone="muted">
        {`${BOOK_COPY.minutes(workout.minutes)} · ${kit}`}
      </Text>
      {workout.parts.map((part) => (
        <PartCard key={part.part} part={part} helpFor={helpFor} />
      ))}
      {hasPictures(workout, helpFor) ? <SectionNote>{MOVES_COPY.movesFrom}</SectionNote> : null}
    </View>
  );
}

function Needed({ item, amount }: Readonly<{ item: string; amount: string | null }>) {
  const { colours, radii, spacing } = useTokens();
  const [ticked, setTicked] = useState(false);
  const words = amount === null ? item : `${amount} ${item}`;
  return (
    <Pressable
      onPress={() => setTicked((was) => !was)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: ticked }}
      accessibilityLabel={words}
      style={[styles.row, { gap: spacing.space3, minHeight: MIN_TOUCH }]}
    >
      <View
        style={[
          styles.box,
          {
            borderColor: colours.border,
            borderRadius: radii.control,
            backgroundColor: ticked ? colours.secondary : colours.card,
          },
        ]}
      >
        {ticked ? <Check size={TICK} color={colours.foreground} strokeWidth={ICON_STROKE} /> : null}
      </View>
      <Text level={4} tone={ticked ? 'muted' : 'default'} style={styles.grow}>
        {words}
      </Text>
    </Pressable>
  );
}

function RecipeView({ recipe }: { readonly recipe: Recipe }) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space3 }}>
      <FigureLine recipe={recipe} />
      <Text level={4} tone="muted">
        {`${BOOK_COPY.minutes(recipe.minutes)} · ${BOOK_COPY.serves(recipe.serves)}`}
      </Text>
      <Text level={4} tone="warning" weight={600}>
        {ITEM_COPY.allergy}
      </Text>
      <Card header={{ label: ITEM_COPY.needs }}>
        <Text level={5} tone="muted">
          {ITEM_COPY.needsHint}
        </Text>
        {recipe.ingredients.map((each, index) => (
          <Needed key={`${each.item}-${index}`} item={each.item} amount={each.amount} />
        ))}
      </Card>
      <Card header={{ label: ITEM_COPY.method }}>
        <View style={{ gap: spacing.space4 }}>
          {recipe.steps.map((step, index) => (
            <View key={`step-${index}`} style={{ gap: spacing.space1 }}>
              <Text variant="eyebrow" tone="muted">
                {ITEM_COPY.step(index + 1)}
              </Text>
              <Text level={4}>{step}</Text>
            </View>
          ))}
        </View>
      </Card>
      {recipe.note === null ? null : (
        <Text level={4} tone="muted">
          {recipe.note}
        </Text>
      )}
    </View>
  );
}

export function ContentView({ content }: { readonly content: Content }) {
  return content.kind === 'workout' ? (
    <WorkoutView workout={content} />
  ) : (
    <RecipeView recipe={content} />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  box: {
    width: BOX,
    height: BOX,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: { flex: 1 },
});
