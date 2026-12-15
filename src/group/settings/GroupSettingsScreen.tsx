// Group settings (C-GS), pushed on Group's stack: the owner's chip, the group, the owner's seasons
// (the warm-up, the next season, changing the dates: PRD-002 US-201), the targets, the forfeit, the
// banter level (the owner's only), the members, the invite, and "For you" (mute,
// leave, and the owner's "Remove a person"). The owner changes the targets and the forfeit through
// the edit sheet, and a tap on another member's row opens the confirm to remove them; a member
// reads the same cards without the changes. After a failed refresh the group stays on screen under
// the out-of-date line.

import { useState } from 'react';
import { View } from 'react-native';

import { localDateOf } from '../../lib/local-day';
import { routes } from '../../navigation/routes';
import { useToday } from '../../today/use-today';
import { useTokens } from '../../styles/theme';
import { Chip, Header, OutOfDateNote, Screen } from '../../ui';
import { GroupStates } from '../GroupStates';
import type { Group } from '../schemas';
import { GROUP_PLACE_COPY, GROUP_SETTINGS_COPY } from '../strings';
import { useGroup } from '../use-group';
import { EditSheet, type Editing } from './EditSheets';
import { BanterCard } from './BanterCard';
import { ForYouCard, RemoveConfirm } from './ForYouCard';
import { InviteCard } from './InviteCard';
import { SeasonsCard } from './SeasonsCard';
import { ForfeitCard, GroupCard, MembersCard, TargetsCard } from './SettingsCards';

/** The group's date: Today's (the server's, on the group's clock) when the phone holds it, else
 * the phone's own; the server checks every season change against its own clock anyway. */
function useGroupToday(): string {
  const today = useToday();
  return today.data?.date ?? localDateOf(new Date());
}

function Cards({ group }: { readonly group: Group }) {
  const { spacing } = useTokens();
  const today = useGroupToday();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const owner = group.role === 'owner';
  return (
    <View style={{ gap: spacing.space4 }}>
      {owner ? <Chip label={GROUP_SETTINGS_COPY.youOwn} tone="accent" /> : null}
      <GroupCard group={group} />
      <SeasonsCard group={group} today={today} />
      <TargetsCard group={group} onEdit={setEditing} />
      <ForfeitCard group={group} onEdit={setEditing} />
      <BanterCard group={group} />
      <MembersCard group={group} onRemove={setRemoving} />
      <InviteCard group={group} />
      <ForYouCard group={group} onRemoving={setRemoving} />
      <EditSheet editing={editing} season={group.season} onClose={() => setEditing(null)} />
      <RemoveConfirm group={group} removing={removing} onRemoving={setRemoving} />
    </View>
  );
}

export function GroupSettingsScreen() {
  const query = useGroup();
  const { spacing } = useTokens();
  return (
    <Screen scroll>
      <Header title={GROUP_SETTINGS_COPY.title} backFallback={routes.group} />
      {query.data === undefined ? (
        <GroupStates query={query} />
      ) : (
        <View style={{ gap: spacing.space3 }}>
          {query.isRefetchError ? <OutOfDateNote words={GROUP_PLACE_COPY.outOfDate} /> : null}
          <Cards group={query.data} />
        </View>
      )}
    </Screen>
  );
}
