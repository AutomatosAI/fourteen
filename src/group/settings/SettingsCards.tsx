// Group settings' cards (C-GS): the group (its name, season and who started it), the targets for
// the season, the forfeit and the members. The owner's rows open the edit sheet; a member's are
// read-only. The banter level is the owner's alone (BanterCard.tsx). The owner's rows for the other
// members open the confirm to remove them (ForYouCard.tsx, which also holds mute and leave).

import { View } from 'react-native';

import { useTokens } from '../../styles/theme';
import { Card, ListRow, Text } from '../../ui';
import { membersInOrder, ownerOf } from '../group-view';
import type { Group, Member, Target } from '../schemas';
import { seasonLabel } from '../season';
import { GROUP_SETTINGS_COPY, SEASON_COPY, START_COPY } from '../strings';
import type { Editing, TargetName } from './EditSheets';

const NAME_LEVEL = 3;
const LINE_LEVEL = 2;

type Edit = (editing: Editing) => void;

export function GroupCard({ group }: { readonly group: Group }) {
  const { spacing } = useTokens();
  const owner = ownerOf(group);
  const started =
    group.role === 'owner'
      ? GROUP_SETTINGS_COPY.youStarted
      : owner
        ? GROUP_SETTINGS_COPY.startedBy(owner.displayName)
        : null;
  return (
    <Card header={{ label: GROUP_SETTINGS_COPY.theGroup }}>
      <View style={{ gap: spacing.space1 }}>
        <Text variant="title" level={NAME_LEVEL}>
          {group.name}
        </Text>
        <Text level={LINE_LEVEL} tone="muted">
          {SEASON_COPY.seasonLine(seasonLabel(group.season))}
        </Text>
        {started ? (
          <Text level={LINE_LEVEL} tone="muted">
            {started}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

const TARGETS: readonly Readonly<{ name: TargetName; label: string; note: string }>[] = [
  { name: 'sessions', label: START_COPY.sessions, note: GROUP_SETTINGS_COPY.sessionsNote },
  { name: 'dryDays', label: START_COPY.dryDays, note: GROUP_SETTINGS_COPY.dryDaysNote },
];

function targetSummary(target: Target, note: string, owner: boolean): string {
  const how = target.proposed ? note : GROUP_SETTINGS_COPY.ownNumber;
  return owner ? `${how} · ${GROUP_SETTINGS_COPY.tapToChange}` : how;
}

export function TargetsCard({ group, onEdit }: { readonly group: Group; readonly onEdit: Edit }) {
  const owner = group.role === 'owner';
  return (
    <Card header={{ label: GROUP_SETTINGS_COPY.targets }} padding="space2">
      {TARGETS.map(({ name, label, note }) => {
        const target = group.season.targets[name];
        return (
          <ListRow
            key={name}
            title={label}
            summary={targetSummary(target, note, owner)}
            trailing={
              <Text variant="title" level={NAME_LEVEL}>
                {String(target.value)}
              </Text>
            }
            accessibilityLabel={`${label}: ${target.value}`}
            onPress={owner ? () => onEdit({ kind: 'target', target: name }) : undefined}
          />
        );
      })}
      <Text level={LINE_LEVEL} tone="muted">
        {GROUP_SETTINGS_COPY.grows}
      </Text>
    </Card>
  );
}

export function ForfeitCard({ group, onEdit }: { readonly group: Group; readonly onEdit: Edit }) {
  const owner = group.role === 'owner';
  const forfeit = group.season.forfeit ?? GROUP_SETTINGS_COPY.noForfeit;
  const setBy = ownerOf(group);
  const memberSummary =
    setBy && group.season.forfeit !== null
      ? GROUP_SETTINGS_COPY.setBy(setBy.displayName)
      : undefined;
  return (
    <Card header={{ label: GROUP_SETTINGS_COPY.forfeit }} padding="space2">
      <ListRow
        title={forfeit}
        summary={owner ? GROUP_SETTINGS_COPY.tapToChange : memberSummary}
        onPress={owner ? () => onEdit({ kind: 'forfeit' }) : undefined}
      />
    </Card>
  );
}

function roleWords(member: Member): string | undefined {
  if (member.you)
    return member.role === 'owner' ? GROUP_SETTINGS_COPY.youOwner : GROUP_SETTINGS_COPY.you;
  return member.role === 'owner' ? GROUP_SETTINGS_COPY.owner : undefined;
}

export function MembersCard({
  group,
  onRemove,
}: {
  readonly group: Group;
  /** The owner's tap on another member: the confirm to remove them. */
  readonly onRemove: (memberId: string) => void;
}) {
  const owner = group.role === 'owner';
  return (
    <Card header={{ label: GROUP_SETTINGS_COPY.members(group.members.length) }} padding="space2">
      {membersInOrder(group.members).map((member) => (
        <ListRow
          key={member.memberId}
          title={member.displayName}
          summary={roleWords(member)}
          accessibilityHint={
            owner && !member.you ? GROUP_SETTINGS_COPY.removeHint(member.displayName) : undefined
          }
          onPress={owner && !member.you ? () => onRemove(member.memberId) : undefined}
        />
      ))}
    </Card>
  );
}
