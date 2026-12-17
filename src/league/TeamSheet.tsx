// What can be done about another team in the league (PRD-004 US-408): report its name, which is
// another group's own words (src/reports, target `team`), and, for an owner, take it out after a
// confirm. Only the owner of the group that runs the league may take one out; the answer names
// nobody as that owner, so an owner is told whose it is here, and the server's refusal says the same.

import { useState } from 'react';

import { ReportSheet } from '../reports/ReportSheet';
import { Button, Sheet, Text, useToast } from '../ui';
import { takeOutRefusal } from './refusals';
import type { Team } from './schemas';
import { Problem, SheetBody } from './SheetParts';
import { LEAGUE_OWNER_COPY } from './strings';
import { useTakeTeamOut } from './use-league';

type Step = 'choose' | 'confirm';

function TakeOut({ team, onClose }: { readonly team: Team; readonly onClose: () => void }) {
  const takeOut = useTakeTeamOut();
  const toast = useToast();
  const go = () =>
    takeOut.mutate(team.teamId, {
      onSuccess: () => {
        onClose();
        toast.show(LEAGUE_OWNER_COPY.takenOut);
      },
    });
  return (
    <SheetBody title={LEAGUE_OWNER_COPY.takeOutTitle(team.name)}>
      <Text level={4}>{LEAGUE_OWNER_COPY.takeOutBody}</Text>
      <Problem words={takeOut.isError ? takeOutRefusal(takeOut.error) : null} />
      <Button label={LEAGUE_OWNER_COPY.takeOutGo} onPress={go} busy={takeOut.isPending} fullWidth />
      <Button label={LEAGUE_OWNER_COPY.cancel} variant="ghost" onPress={onClose} fullWidth />
    </SheetBody>
  );
}

function Choose(props: {
  readonly team: Team;
  readonly owner: boolean;
  readonly onReport: () => void;
  readonly onTakeOut: () => void;
  readonly onClose: () => void;
}) {
  return (
    <SheetBody title={props.team.name}>
      <Button
        label={LEAGUE_OWNER_COPY.report}
        variant="outline"
        onPress={props.onReport}
        fullWidth
      />
      {props.owner ? (
        <>
          <Button
            label={LEAGUE_OWNER_COPY.takeOut}
            variant="outline"
            onPress={props.onTakeOut}
            fullWidth
          />
          <Text level={4} tone="muted">
            {LEAGUE_OWNER_COPY.takeOutNote}
          </Text>
        </>
      ) : null}
      <Button label={LEAGUE_OWNER_COPY.close} variant="ghost" onPress={props.onClose} fullWidth />
    </SheetBody>
  );
}

function Body(props: {
  readonly team: Team;
  readonly owner: boolean;
  readonly onReport: () => void;
  readonly onClose: () => void;
}) {
  const [step, setStep] = useState<Step>('choose');
  if (step === 'confirm') return <TakeOut team={props.team} onClose={props.onClose} />;
  return <Choose {...props} onTakeOut={() => setStep('confirm')} />;
}

export function TeamSheet(props: {
  /** The team pressed, or null while none is. */
  readonly team: Team | null;
  /** Whether the person owns the group on screen. */
  readonly owner: boolean;
  readonly onClose: () => void;
}) {
  const { team, onClose } = props;
  const [reporting, setReporting] = useState<string | null>(null);
  return (
    <>
      <Sheet visible={team !== null} onClose={onClose}>
        {team === null ? null : (
          <Body
            key={team.teamId}
            team={team}
            owner={props.owner}
            onReport={() => {
              setReporting(team.teamId);
              onClose();
            }}
            onClose={onClose}
          />
        )}
      </Sheet>
      <ReportSheet
        visible={reporting !== null}
        target={{ kind: 'team', teamId: reporting ?? '' }}
        onClose={() => setReporting(null)}
      />
    </>
  );
}
