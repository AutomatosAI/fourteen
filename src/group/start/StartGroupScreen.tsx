// Start a group (US-103; frames C-05): the name, then the season, the targets and the forfeit,
// then the invite, three steps drawn by one route so Back walks the steps. The group is started
// at the end of step 2 (POST /v1/groups) with the phone's time zone as the group's; a refusal
// reads in words (refusals.ts). The person is read again only at Done, so the gate leaves step 3
// on screen until the person has seen the invite.

import { useRouter } from 'expo-router';
import { useState } from 'react';

import { routes } from '../../navigation/routes';
import { useRefreshPerson } from '../../onboarding/use-me';
import { forfeitProblem, forfeitToSend, forfeitWords } from '../group-view';
import { refusalWords } from '../refusals';
import { useOneAtATime } from '../../lib/one-at-a-time';
import { tidy } from '../../lib/typed-names';
import { JANUARY_2027 } from '../season';
import { phoneTimeZone } from '../time-zone';
import { useStartGroup } from '../use-group';
import { InviteStep } from './InviteStep';
import { NameStep } from './NameStep';
import { SeasonStep } from './SeasonStep';

/** Starts the group from the two steps' answers; what a refusal or a too-long forfeit says. */
function useStart(name: string, forfeit: string) {
  const start = useStartGroup();
  const once = useOneAtATime();
  const [forfeitError, setForfeitError] = useState<string | undefined>();
  const submit = () => {
    const problem = forfeitProblem(forfeit);
    setForfeitError(forfeitWords(problem));
    if (problem !== null) return;
    const group = {
      name: tidy(name),
      timeZone: phoneTimeZone(),
      season: JANUARY_2027,
      forfeit: forfeitToSend(forfeit),
    };
    // one create at a time: a second would come back already_in_group while the first worked
    once((done) => start.mutate(group, { onSettled: done }));
  };
  const note = start.isError ? refusalWords(start.error) : undefined;
  return { start, submit, forfeitError, note };
}

/** Done: the person is read again, then the Group place opens in place of the flow. */
function useFinish() {
  const router = useRouter();
  const refresh = useRefreshPerson();
  const [finishing, setFinishing] = useState(false);
  const finish = async () => {
    setFinishing(true);
    try {
      await refresh();
      router.replace(routes.group);
    } finally {
      setFinishing(false);
    }
  };
  return { finishing, finish: () => void finish() };
}

export function StartGroupScreen() {
  const [step, setStep] = useState<'name' | 'season'>('name');
  const [name, setName] = useState('');
  const [forfeit, setForfeit] = useState('');
  const { start, submit, forfeitError, note } = useStart(name, forfeit);
  const { finishing, finish } = useFinish();
  if (start.data !== undefined) {
    return <InviteStep group={start.data} finishing={finishing} onDone={finish} />;
  }
  if (step === 'name') {
    return <NameStep name={name} onName={setName} onNext={() => setStep('season')} />;
  }
  return (
    <SeasonStep
      forfeit={forfeit}
      onForfeit={setForfeit}
      forfeitError={forfeitError}
      note={note}
      busy={start.isPending}
      onBack={() => setStep('name')}
      onNext={submit}
    />
  );
}
