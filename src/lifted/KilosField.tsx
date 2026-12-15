// What you lifted, on a move of a workout's main part (PRD-002 US-204): the kilos used this time,
// kept on this phone only when the field is left or submitted, with last time's under it ("Last
// time: 20 kg"). A value that is not one is not kept, and the field says why.

import { useState } from 'react';

import { TextField } from '../ui';
import { kilosWords, lastTime, thisTime, typedKilos } from './lifted';
import { LIFTED_COPY } from './strings';
import { keepLifted, useLifted } from './use-lifted';

export type KilosFieldProps = {
  /** The move's name: what the kilos are kept by. */
  readonly move: string;
  /** When the workout began: what was typed since is this time's. */
  readonly startedAt: number;
};

export function KilosField({ move, startedAt }: KilosFieldProps) {
  const lifted = useLifted();
  const now = thisTime(lifted, move, startedAt);
  const [typed, setTyped] = useState(() => (now === null ? '' : String(now)));
  const [wrong, setWrong] = useState(false);
  const before = lastTime(lifted, move, startedAt);
  const keep = () => {
    if (typed.trim() === '') return setWrong(false);
    const kg = typedKilos(typed);
    setWrong(kg === null);
    if (kg !== null) keepLifted(move, kg, startedAt);
  };
  return (
    <TextField
      label={LIFTED_COPY.field}
      value={typed}
      onChangeText={setTyped}
      onBlur={keep}
      onSubmitEditing={keep}
      keyboardType="decimal-pad"
      returnKeyType="done"
      helper={before === null ? LIFTED_COPY.helper : LIFTED_COPY.lastTime(kilosWords(before.kg))}
      error={wrong ? LIFTED_COPY.problem : undefined}
    />
  );
}
