// What you lifted, on a move of a workout's main part (PRD-002 US-204): the kilos used this time,
// kept on this phone only, as soon as a valid value is typed (so Done tapped straight after loses
// nothing), with last time's under it ("Last time: 20 kg"), and a little more to try when every rep was
// done then: said, never typed for the person. A value that is not one is not kept,
// and the field says why once it is left (kilosTyping).

import { useState } from 'react';

import { TextField } from '../ui';
import { kilosTyping, kilosWords, lastTime, moreKilos, thisTime, type Used } from './lifted';
import { LIFTED_COPY } from './strings';
import { keepLifted, useLifted } from './use-lifted';

function helperWords(before: Used | null): string {
  if (before === null) return LIFTED_COPY.helper;
  const more = moreKilos(before);
  return more === null
    ? LIFTED_COPY.lastTime(kilosWords(before.kg))
    : LIFTED_COPY.tryMore(kilosWords(before.kg), kilosWords(more));
}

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
  const take = (text: string, left: boolean) => {
    const typing = kilosTyping(text, left);
    setWrong(typing.wrong);
    if (typing.keep !== null) keepLifted(move, typing.keep, startedAt);
  };
  const onType = (text: string) => {
    setTyped(text);
    take(text, false);
  };
  const leave = () => take(typed, true);
  return (
    <TextField
      label={LIFTED_COPY.field}
      value={typed}
      onChangeText={onType}
      onBlur={leave}
      onSubmitEditing={leave}
      keyboardType="decimal-pad"
      returnKeyType="done"
      helper={helperWords(before)}
      error={wrong ? LIFTED_COPY.problem : undefined}
    />
  );
}
