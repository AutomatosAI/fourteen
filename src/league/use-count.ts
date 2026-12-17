// "Count me in" wired to the app (count.ts, ask.ts): whether the card and the switch show for the
// group on screen, the choice itself (the wording "2027-05" first, then what was asked for), and the
// card's one answer kept on the phone. The switch changes only once the server has it, and the
// league is read again then, for the team's average moves. Tests never import this file (it opens
// the native store): they test count.ts and ask.ts.

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { queryKeys } from '../api/query-keys';
import { needsMoreConsent } from '../consent/health';
import { useGroupClient, useMyGroups } from '../group/use-on-screen';
import { keptEntry, useKept } from '../lib/use-kept';
import { useMe } from '../onboarding/use-me';
import { liveNow } from '../session/generation';
import type { Sharing } from '../sharing/schemas';
import { useSharing } from '../sharing/use-sharing';
import { useToast } from '../ui';
import { countInLeague } from './api';
import {
  askedWith,
  askedWithout,
  LEAGUE_ASK_STORAGE_KEY,
  LEAGUE_ASKED_FIRST,
  LeagueAskedSchema,
  showsCountAsk,
  showsCountSwitch,
} from './ask';
import { setCounted, type CountPorts } from './count';
import { leagueMovedOn, leagueRefusal } from './refusals';
import { COUNT_COPY } from './strings';
import { useLeague } from './use-league';
import { ownTeam } from './view';

const askedEntry = keptEntry(LEAGUE_ASK_STORAGE_KEY, LeagueAskedSchema, LEAGUE_ASKED_FIRST);

/** A group left (src/leaving): its answer goes from the phone with the rest of the group. */
export function forgetLeagueAsk(groupId: string): void {
  const kept = askedEntry.get();
  const next = askedWithout(kept, groupId);
  if (next.length !== kept.length) askedEntry.set(next);
}

function useCountPorts(): CountPorts {
  const { client, groupId } = useGroupClient();
  const queryClient = useQueryClient();
  return {
    put: (on) => countInLeague(client, on),
    note: (on) => {
      const key = queryKeys.sharing(groupId);
      void queryClient.cancelQueries({ queryKey: key }).then(() => {
        queryClient.setQueryData<Sharing>(key, (now) =>
          now === undefined ? now : { ...now, league: on },
        );
        return queryClient.invalidateQueries({ queryKey: key });
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.league(groupId) });
    },
    live: liveNow(),
  };
}

export type CountChoice = Readonly<{
  busy: boolean;
  /** Counts the person in, the wording first when they have not agreed to it. */
  turnOn: () => void;
  turnOff: () => void;
  /** The wording's sheet (src/dinners/WordingSheet.tsx). */
  wording: Readonly<{
    visible: boolean;
    agreed: string | null;
    onAgreed: () => void;
    onClose: () => void;
  }>;
}>;

/** The choice, for the card and for the switch; `onDone` once the server has it. */
export function useCountChoice(onDone?: () => void): CountChoice {
  const ports = useCountPorts();
  const queryClient = useQueryClient();
  const { groupId } = useGroupClient();
  const consent = useMe().data?.consent;
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const put = async (on: boolean) => {
    setBusy(true);
    const outcome = await setCounted(ports, on);
    setBusy(false);
    if (outcome.kind === 'consent') return setAsking(true);
    if (outcome.kind === 'failed') {
      if (leagueMovedOn(outcome.error)) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.league(groupId) });
      }
      return toast.show(on ? leagueRefusal(outcome.error) : COUNT_COPY.couldNotStop);
    }
    toast.show(on ? COUNT_COPY.on : COUNT_COPY.off);
    onDone?.();
  };
  const turnOn = () => {
    if (busy) return;
    if (consent === undefined || needsMoreConsent(consent)) return setAsking(true);
    void put(true);
  };
  return {
    busy,
    turnOn,
    turnOff: () => (busy ? undefined : void put(false)),
    wording: {
      visible: asking,
      agreed: consent?.version ?? null,
      onAgreed: () => {
        setAsking(false);
        void put(true);
      },
      onClose: () => setAsking(false),
    },
  };
}

/** The card shown once: whether it shows now, and remembering either answer. */
export function useCountAsk() {
  const { groupId } = useGroupClient();
  const { query } = useLeague();
  const sharing = useSharing().data;
  const asked = useKept(askedEntry);
  const league = query.data ?? null;
  const teamId = league === null ? undefined : ownTeam(league)?.teamId;
  return {
    league: showsCountAsk({ groupId, league, sharing, asked }) ? league : null,
    answered: () => {
      if (teamId !== undefined) askedEntry.set(askedWith(askedEntry.get(), groupId, teamId));
    },
  };
}

/** The switch's state for What the group sees and the League view; null while it does not show. */
export function useCountSwitch() {
  const { query } = useLeague();
  const { onScreen, several } = useMyGroups();
  const sharing = useSharing().data;
  if (sharing === undefined || !showsCountSwitch(query.data, sharing)) return null;
  return {
    on: sharing.league === true,
    sharing,
    groupName: several ? (onScreen?.name ?? null) : null,
  };
}
