// "Add my money kept" in What the group sees (PRD-004 US-410), for the group on screen: off until
// the person turns it on. Turning it on asks for the wording "2027-05" first when they have not
// agreed to it, then opens the sheet that says what the group will see; turning it off deletes the
// figure on the server and needs no wording. While it is on, what a person adding should know is
// under it (share-view.ts). Keeping the figure in step is GoalKeeper.tsx's. Nothing is drawn with no
// goal, or by a server before goals.

import { useState } from 'react';
import { View } from 'react-native';

import { needsMoreConsent } from '../consent/health';
import { WordingSheet } from '../dinners/WordingSheet';
import { DrinksSheet } from '../drinks/DrinksSheet';
import { useDrinks } from '../drinks/use-drinks';
import { useGroup } from '../group/use-group';
import { useMyGroups } from '../group/use-on-screen';
import { useMe } from '../onboarding/use-me';
import type { Sharing } from '../sharing/schemas';
import { useWhoSees } from '../sharing/use-who-sees';
import { useTokens } from '../styles/theme';
import { useToday } from '../today/use-today';
import { WhoSees } from '../today/WhoSees';
import { Card, SwitchRow, Text } from '../ui';
import type { Figure } from './api';
import { GoalShareSheet } from './GoalShareSheet';
import type { Goal } from './schemas';
import { shareNote, showsGoalShare } from './share-view';
import { GOAL_COPY, GOAL_SHARE_COPY } from './strings';
import { useGoalActions } from './use-goal-share';

/** The one sheet open: the wording, the preview, or the usual week on the way to it. */
type Step = 'wording' | 'preview' | 'usualWeek' | null;

/** The switch's steps: the wording, then the preview, then the figure sent. */
function useSteps() {
  const actions = useGoalActions();
  const consent = useMe().data?.consent;
  const [step, setStep] = useState<Step>(null);
  const needsWording = consent === undefined || needsMoreConsent(consent);
  const add = async (figure: Figure) => {
    const outcome = await actions.turnOn(figure);
    if (outcome === 'on') setStep(null);
    if (outcome === 'consent') setStep('wording');
  };
  return {
    step,
    busy: actions.busy,
    agreed: consent?.version ?? null,
    add: (figure: Figure) => void add(figure),
    go: setStep,
    change: (on: boolean) => {
      if (!on) return actions.turnOff();
      setStep(needsWording ? 'wording' : 'preview');
    },
  };
}

function Sheets(props: {
  readonly steps: ReturnType<typeof useSteps>;
  readonly goal: Goal | null;
  readonly sharing: Sharing;
}) {
  const { steps, goal } = props;
  const usual = useDrinks();
  const today = useToday();
  const close = () => steps.go(null);
  return (
    <>
      <WordingSheet
        visible={steps.step === 'wording'}
        agreed={steps.agreed}
        onAgreed={() => steps.go('preview')}
        onClose={close}
      />
      {goal === null ? null : (
        <GoalShareSheet
          visible={steps.step === 'preview'}
          goal={goal}
          usual={usual}
          dry={today.data?.dry}
          failed={today.isError}
          steppedBack={props.sharing.steppedBack === true}
          busy={steps.busy}
          onAdd={steps.add}
          onUsualWeek={() => steps.go('usualWeek')}
          onClose={close}
        />
      )}
      <DrinksSheet
        visible={steps.step === 'usualWeek'}
        kept={usual}
        onClose={() => steps.go('preview')}
      />
    </>
  );
}

export function GoalShareCard({ sharing }: { readonly sharing: Sharing }) {
  const { spacing } = useTokens();
  const goal = useGroup().data?.goal;
  const { onScreen, several } = useMyGroups();
  const usual = useDrinks();
  const dry = useToday().data?.dry;
  const seen = useWhoSees();
  const steps = useSteps();
  if (goal === undefined || !showsGoalShare(sharing, goal)) return null;
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        {several && onScreen !== null ? (
          <Text level={4}>{GOAL_SHARE_COPY.forGroup(onScreen.name)}</Text>
        ) : null}
        <SwitchRow
          title={GOAL_SHARE_COPY.title}
          detail={goal === null ? GOAL_SHARE_COPY.detailNoGoal : GOAL_SHARE_COPY.detail(goal.title)}
          note={shareNote({ sharing, goal, usual, dry })}
          value={sharing.goal === true}
          disabled={steps.busy}
          onChange={steps.change}
        />
        <WhoSees
          seen={sharing.goal === true ? seen('group.goal') : 'you'}
          what={GOAL_SHARE_COPY.money}
        />
        <Text level={4} tone="muted">
          {GOAL_COPY.tracking}
        </Text>
      </View>
      <Sheets steps={steps} goal={goal} sharing={sharing} />
    </Card>
  );
}
