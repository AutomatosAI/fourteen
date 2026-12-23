// Add a thing to the group's list: what to get, how much, and where in the shop, in a sheet. A
// refusal keeps what was typed and says why. The wording 2027-06, when it is still wanted, takes the
// form's place in the same sheet, and what was typed waits behind it.

import Plus from 'lucide-react-native/icons/plus';
import Check from 'lucide-react-native/icons/check';
import { useState } from 'react';
import { View } from 'react-native';

import { isSharedRefusal, useMoreFirst } from '../consent/MoreFirst';
import { SHARED_WORDING } from '../consent/late-wordings';
import { AISLES, type Aisle } from '../dinners/content';
import { SHOPPING_COPY } from '../dinners/strings';
import { useTokens } from '../styles/theme';
import { Button, ListRow, Sheet, Text, TextField, useAnnounce, useToast } from '../ui';
import { ICON_STROKE } from '../ui/paint';
import { AddedLines } from './AddedLines';
import { addableOf, addRefusalWords, AMOUNT_MOST, ITEM_MOST, type Typed } from './add';
import type { AddBody } from './schemas';
import { GROUP_LIST_COPY } from './strings';
import { useAddThing } from './use-list-changes';

const NOTHING: Typed = Object.freeze({ item: '', amount: '', aisle: 'other' });
const TICK_SIZE = 20;

function Aisles({ value, onPick }: Readonly<{ value: Aisle; onPick: (aisle: Aisle) => void }>) {
  const { colours } = useTokens();
  return (
    <View>
      <Text variant="eyebrow" tone="muted">
        {GROUP_LIST_COPY.aisle}
      </Text>
      {AISLES.map((aisle) => (
        <ListRow
          key={aisle}
          title={SHOPPING_COPY.aisles[aisle]}
          selected={value === aisle}
          trailing={
            value === aisle ? (
              <Check size={TICK_SIZE} color={colours.foreground} strokeWidth={ICON_STROKE} />
            ) : (
              <View />
            )
          }
          onPress={() => onPick(aisle)}
        />
      ))}
    </View>
  );
}

type FormProps = Readonly<{ week: string; onDone: () => void }>;

function useForm({ week, onDone }: FormProps) {
  const toast = useToast();
  const add = useAddThing(week);
  const more = useMoreFirst(SHARED_WORDING);
  const [typed, setTyped] = useState(NOTHING);
  const [problem, setProblem] = useState<string | null>(null);
  const send = (body: AddBody) =>
    add.mutate(body, {
      onSuccess: () => {
        setTyped(NOTHING);
        toast.show(GROUP_LIST_COPY.added);
        onDone();
      },
      onError: (error) => {
        if (isSharedRefusal(error)) more.ask(() => send(body));
        else setProblem(addRefusalWords(error));
      },
    });
  const submit = () => {
    const addable = addableOf(typed);
    setProblem(addable.kind === 'refused' ? addable.words : null);
    if (addable.kind === 'body') more.first(() => send(addable.body));
  };
  const change = (next: Partial<Typed>) => setTyped((was) => ({ ...was, ...next }));
  return { typed, change, problem, submit, more, busy: add.isPending };
}

function Form(props: FormProps) {
  const { spacing } = useTokens();
  const { typed, change, problem, submit, more, busy } = useForm(props);
  useAnnounce(problem);
  // Return does what the key does, and nothing while the key would
  const accept = () => {
    if (!busy && typed.item.trim() !== '') submit();
  };
  if (more.waiting !== null) return <AddedLines more={more} />;
  return (
    <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {GROUP_LIST_COPY.add}
      </Text>
      <TextField
        label={GROUP_LIST_COPY.item}
        value={typed.item}
        onChangeText={(item) => change({ item })}
        maxLength={ITEM_MOST}
        onSubmitEditing={accept}
      />
      <TextField
        label={GROUP_LIST_COPY.amount}
        helper={GROUP_LIST_COPY.amountHelper}
        value={typed.amount}
        onChangeText={(amount) => change({ amount })}
        maxLength={AMOUNT_MOST}
        onSubmitEditing={accept}
      />
      <Aisles value={typed.aisle} onPick={(aisle) => change({ aisle })} />
      {problem === null ? null : (
        <Text level={4} tone="danger" accessibilityLiveRegion="polite">
          {problem}
        </Text>
      )}
      <Button
        label={GROUP_LIST_COPY.addConfirm}
        onPress={submit}
        disabled={typed.item.trim() === ''}
        busy={busy}
        fullWidth
      />
      <Button label={GROUP_LIST_COPY.cancel} variant="ghost" onPress={props.onDone} fullWidth />
    </View>
  );
}

export function AddThing({ week }: Pick<FormProps, 'week'>) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        label={GROUP_LIST_COPY.add}
        icon={Plus}
        variant="outline"
        onPress={() => setOpen(true)}
        fullWidth
      />
      <Sheet visible={open} onClose={() => setOpen(false)}>
        {open ? <Form week={week} onDone={() => setOpen(false)} /> : null}
      </Sheet>
    </>
  );
}
