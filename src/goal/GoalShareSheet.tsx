// The sheet before the money kept is added to the goal (PRD-004 US-410; the weight percent's
// pattern, src/weight-share/ShareSheet.tsx): what the group will see, that only the total is seen,
// the person's figure now, that the total would be theirs alone while nobody else adds, and that it
// is tracking only. With no usual week, or one in another money sign, it says so and opens it
// (src/drinks/DrinksSheet.tsx); for a person not doing dry days it says where that is changed. The
// wording "2027-05" is asked first by whoever opens this (GoalShareCard.tsx). Nothing is sent
// before Add it.

import { View } from 'react-native';

import { moneyWords } from '../drinks/strings';
import { Problem, SheetBody } from '../league/SheetParts';
import { useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import { Button, Card, Sheet, Text } from '../ui';
import type { Drinks } from '../drinks/drinks';
import type { Figure } from './api';
import { blockerOf, figureOf, type DryDays } from './figure';
import type { Goal } from './schemas';
import { aloneLine, previewLine } from './share-view';
import { GOAL_COPY, GOAL_SHARE_COPY } from './strings';

const LINE_LEVEL = 4;

type AskProps = Readonly<{
  goal: Goal;
  usual: Drinks;
  /** Today's dry days; undefined while they are not read. */
  dry: DryDays | undefined;
  /** Today could not be read: there is no figure to show or send. */
  failed: boolean;
  steppedBack: boolean;
  busy: boolean;
  onAdd: (figure: Figure) => void;
  onUsualWeek: () => void;
  onClose: () => void;
}>;

function Preview({
  goal,
  figure,
  steppedBack,
}: Pick<AskProps, 'goal' | 'steppedBack'> & { readonly figure: Figure }) {
  const { spacing } = useTokens();
  return (
    <>
      <Card>
        <View style={{ gap: spacing.space2 }}>
          <Text variant="eyebrow" tone="muted">
            {GOAL_SHARE_COPY.previewHead}
          </Text>
          <Text variant="title" level={LINE_LEVEL}>
            {previewLine(goal, figure)}
          </Text>
          <WhoSees seen="total" />
        </View>
      </Card>
      <Text level={LINE_LEVEL}>{GOAL_SHARE_COPY.onlyTotal}</Text>
      <Text level={LINE_LEVEL}>
        {GOAL_SHARE_COPY.yours(moneyWords(figure.currency, figure.amount))}
      </Text>
      <Text level={LINE_LEVEL} weight={600}>
        {aloneLine(goal)}
      </Text>
      {steppedBack ? <Text level={LINE_LEVEL}>{GOAL_SHARE_COPY.steppedBack}</Text> : null}
    </>
  );
}

/** Why there is nothing to add, with the way to change it where it is on this phone. */
function InTheWay({ goal, usual, dry, failed, onUsualWeek }: AskProps) {
  if (dry === undefined) {
    const words = failed ? GOAL_SHARE_COPY.noSignal : GOAL_SHARE_COPY.reading;
    return failed ? <Problem words={words} /> : <Text level={LINE_LEVEL}>{words}</Text>;
  }
  const blocker = blockerOf(usual, dry, goal);
  if (blocker === 'notDry') return <Text level={LINE_LEVEL}>{GOAL_SHARE_COPY.notDry}</Text>;
  const differs = usual !== null && blocker === 'currency';
  return (
    <>
      <Text level={LINE_LEVEL}>
        {differs
          ? GOAL_SHARE_COPY.differs(usual.currency, goal.currency)
          : GOAL_SHARE_COPY.noUsualWeek}
      </Text>
      <Button
        label={differs ? GOAL_SHARE_COPY.changeUsualWeek : GOAL_SHARE_COPY.setUsualWeek}
        variant="outline"
        onPress={onUsualWeek}
        fullWidth
      />
    </>
  );
}

function Ask(props: AskProps) {
  const { goal, usual, dry } = props;
  const able = dry !== undefined && blockerOf(usual, dry, goal) === null;
  const figure = able ? figureOf(usual, dry) : null;
  return (
    <SheetBody title={GOAL_SHARE_COPY.sheetTitle}>
      {figure === null ? (
        <InTheWay {...props} />
      ) : (
        <Preview goal={goal} figure={figure} steppedBack={props.steppedBack} />
      )}
      <Text level={LINE_LEVEL} tone="muted">
        {GOAL_COPY.tracking}
      </Text>
      {figure === null ? null : (
        <Button
          label={GOAL_SHARE_COPY.turnOn}
          onPress={() => props.onAdd(figure)}
          busy={props.busy}
          fullWidth
        />
      )}
      <Button label={GOAL_SHARE_COPY.notNow} variant="ghost" onPress={props.onClose} fullWidth />
    </SheetBody>
  );
}

export function GoalShareSheet({ visible, ...ask }: AskProps & { readonly visible: boolean }) {
  return (
    <Sheet visible={visible} onClose={ask.onClose}>
      {visible ? <Ask {...ask} /> : null}
    </Sheet>
  );
}
