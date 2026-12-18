// The owner takes their group out of the league (PRD-004 US-408): what goes, then Leave or Cancel.
// A refusal keeps the sheet open and says why.

import { Button, Sheet, Text, useToast } from '../ui';
import { leagueRefusal } from './refusals';
import { Problem, SheetBody } from './SheetParts';
import { LEAGUE_OWNER_COPY } from './strings';
import { useLeaveLeague } from './use-league';

function Confirm({ league, onClose }: { readonly league: string; readonly onClose: () => void }) {
  const leave = useLeaveLeague();
  const toast = useToast();
  const go = () =>
    leave.mutate(undefined, {
      onSuccess: () => {
        onClose();
        toast.show(LEAGUE_OWNER_COPY.left);
      },
    });
  return (
    <SheetBody title={LEAGUE_OWNER_COPY.leaveTitle(league)}>
      <Text level={4}>{LEAGUE_OWNER_COPY.leaveBody}</Text>
      <Problem words={leave.isError ? leagueRefusal(leave.error) : null} />
      <Button label={LEAGUE_OWNER_COPY.leaveGo} onPress={go} busy={leave.isPending} fullWidth />
      <Button label={LEAGUE_OWNER_COPY.cancel} variant="ghost" onPress={onClose} fullWidth />
    </SheetBody>
  );
}

export function LeaveLeagueSheet(props: {
  readonly visible: boolean;
  readonly league: string;
  readonly onClose: () => void;
}) {
  return (
    <Sheet visible={props.visible} onClose={props.onClose}>
      {props.visible ? <Confirm league={props.league} onClose={props.onClose} /> : null}
    </Sheet>
  );
}
