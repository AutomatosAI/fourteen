// The owner's sheet for the goal (PRD-004 US-410): what it is for, its money sign, a figure to reach
// or none, and that it is tracking only. Another money sign takes everybody's figure out, and the
// sheet says so before it is saved. Taking the goal away asks first. A refusal keeps the sheet and
// what was typed, and says why.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CURRENCIES, type Currency } from '../drinks/drinks';
import { Problem, SheetBody } from '../league/SheetParts';
import { useTokens } from '../styles/theme';
import { Button, Pill, Sheet, Text, TextField, useAnnounce, useToast } from '../ui';
import { goalRefusal } from './refusals';
import { TITLE_MOST, type Goal } from './schemas';
import { GOAL_COPY, GOAL_OWNER_COPY } from './strings';
import { titleProblem, typedTarget } from './typed';
import { useRemoveGoal, useSaveGoal } from './use-goal';

/** Room for the target's six figures and a separator. */
const TARGET_TYPED_MOST = 8;

function Money({
  value,
  onPick,
}: {
  readonly value: Currency;
  readonly onPick: (c: Currency) => void;
}) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space2 }}>
      <Text level={4} weight={600}>
        {GOAL_OWNER_COPY.currency}
      </Text>
      <View style={[styles.row, { gap: spacing.space2 }]}>
        {CURRENCIES.map((sign) => (
          <Pill key={sign} label={sign} selected={value === sign} onPress={() => onPick(sign)} />
        ))}
      </View>
    </View>
  );
}

/** What the owner typed, what is wrong with it once they try, and the goal it makes. */
function useForm(goal: Goal | null) {
  const [title, setTitle] = useState(goal?.title ?? '');
  const [currency, setCurrency] = useState<Currency>(goal?.currency ?? CURRENCIES[0]);
  const [target, setTarget] = useState(goal?.target == null ? '' : String(goal.target));
  const [tried, setTried] = useState(false);
  const wrongTitle = titleProblem(title);
  const typed = typedTarget(target);
  return {
    title: { value: title, set: setTitle, problem: tried ? wrongTitle : undefined },
    currency: { value: currency, set: setCurrency },
    target: {
      value: target,
      set: setTarget,
      problem: tried && !typed.ok ? GOAL_OWNER_COPY.targetProblem : undefined,
    },
    /** The goal to send, or null when something typed is wrong (said from then on). */
    made: () => {
      setTried(true);
      return wrongTitle === undefined && typed.ok ? { title, currency, target: typed.value } : null;
    },
  };
}

type FormProps = Readonly<{ goal: Goal | null; onRemove: () => void; onClose: () => void }>;

function Form({ goal, onRemove, onClose }: FormProps) {
  const save = useSaveGoal();
  const toast = useToast();
  const form = useForm(goal);
  const signChanges = goal !== null && goal.adding > 0 && form.currency.value !== goal.currency;
  useAnnounce(signChanges ? GOAL_OWNER_COPY.currencyWarning : null);
  const send = () => {
    const made = form.made();
    if (made === null || save.isPending) return;
    save.mutate(made, {
      onSuccess: () => {
        onClose();
        toast.show(GOAL_OWNER_COPY.saved);
      },
    });
  };
  return (
    <SheetBody title={goal === null ? GOAL_OWNER_COPY.sheetNew : GOAL_OWNER_COPY.sheetChange}>
      <Text level={4}>{GOAL_OWNER_COPY.lead}</Text>
      <TextField
        label={GOAL_OWNER_COPY.title}
        placeholder={GOAL_OWNER_COPY.titlePlaceholder}
        error={form.title.problem}
        value={form.title.value}
        onChangeText={form.title.set}
        maxLength={TITLE_MOST * 2}
        disabled={save.isPending}
        onSubmitEditing={send}
      />
      <Money value={form.currency.value} onPick={form.currency.set} />
      {signChanges ? (
        <Text level={4} tone="accent" accessibilityLiveRegion="polite">
          {GOAL_OWNER_COPY.currencyWarning}
        </Text>
      ) : null}
      <TextField
        label={GOAL_OWNER_COPY.target}
        helper={GOAL_OWNER_COPY.targetHelper}
        error={form.target.problem}
        value={form.target.value}
        onChangeText={form.target.set}
        keyboardType="number-pad"
        maxLength={TARGET_TYPED_MOST}
        disabled={save.isPending}
        onSubmitEditing={send}
      />
      <Text level={4} tone="muted">
        {GOAL_COPY.tracking}
      </Text>
      <Problem words={save.isError ? goalRefusal(save.error) : null} />
      <Button label={GOAL_OWNER_COPY.save} onPress={send} busy={save.isPending} fullWidth />
      {goal === null ? null : (
        <Button
          label={GOAL_OWNER_COPY.remove}
          variant="outline"
          onPress={onRemove}
          disabled={save.isPending}
          fullWidth
        />
      )}
      <Button label={GOAL_OWNER_COPY.cancel} variant="ghost" onPress={onClose} fullWidth />
    </SheetBody>
  );
}

function Remove({ goal, onClose }: { readonly goal: Goal; readonly onClose: () => void }) {
  const remove = useRemoveGoal();
  const toast = useToast();
  const go = () =>
    remove.mutate(undefined, {
      onSuccess: () => {
        onClose();
        toast.show(GOAL_OWNER_COPY.removed);
      },
    });
  return (
    <SheetBody title={GOAL_OWNER_COPY.removeTitle(goal.title)}>
      <Text level={4}>{GOAL_OWNER_COPY.removeBody}</Text>
      <Problem words={remove.isError ? goalRefusal(remove.error) : null} />
      <Button label={GOAL_OWNER_COPY.removeGo} onPress={go} busy={remove.isPending} fullWidth />
      <Button label={GOAL_OWNER_COPY.cancel} variant="ghost" onPress={onClose} fullWidth />
    </SheetBody>
  );
}

function Body({ goal, onClose }: { readonly goal: Goal | null; readonly onClose: () => void }) {
  const [removing, setRemoving] = useState(false);
  if (removing && goal !== null) return <Remove goal={goal} onClose={onClose} />;
  return <Form goal={goal} onRemove={() => setRemoving(true)} onClose={onClose} />;
}

/** Each opening starts from what the server holds. */
export function GoalSheet(props: {
  readonly visible: boolean;
  readonly goal: Goal | null;
  readonly onClose: () => void;
}) {
  return (
    <Sheet visible={props.visible} onClose={props.onClose}>
      {props.visible ? <Body goal={props.goal} onClose={props.onClose} /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap' },
});
