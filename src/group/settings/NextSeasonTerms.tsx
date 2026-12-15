// The next season's own targets and forfeit in Group settings' seasons card (PRD-002 US-201), while
// a season runs and another is to come: "From 1 January", then its sessions, its dry days and its
// forfeit. Every member reads them; the owner's rows open the same edit sheets as the current
// season's, sent with the next season's id (PATCH /v1/groups/current with `seasonId`). Nothing is
// drawn for a server older than these fields.

import { View } from 'react-native';

import { useTokens } from '../../styles/theme';
import { ListRow, Text } from '../../ui';
import type { Group, Target } from '../schemas';
import { dayAndMonth } from '../season';
import { GROUP_SETTINGS_COPY, SEASON_ACTIONS_COPY, START_COPY } from '../strings';
import { nextTermsOf } from '../season-actions';
import type { Editing, TargetName } from './EditSheets';

const HEAD_LEVEL = 3;
const VALUE_LEVEL = 3;

const ROWS: readonly Readonly<{ name: TargetName; label: string; note: string }>[] = [
  { name: 'sessions', label: START_COPY.sessions, note: GROUP_SETTINGS_COPY.sessionsNote },
  { name: 'dryDays', label: START_COPY.dryDays, note: GROUP_SETTINGS_COPY.dryDaysNote },
];

function howSet(target: Target, note: string, owner: boolean): string {
  const how = target.proposed ? note : GROUP_SETTINGS_COPY.ownNumber;
  return owner ? `${how} · ${GROUP_SETTINGS_COPY.tapToChange}` : how;
}

export type NextSeasonTermsProps = Readonly<{
  group: Group;
  onEdit: (editing: Editing) => void;
}>;

export function NextSeasonTerms({ group, onEdit }: NextSeasonTermsProps) {
  const { spacing } = useTokens();
  const terms = nextTermsOf(group);
  const next = group.nextSeason;
  if (terms === null || !next) return null;
  const owner = group.role === 'owner';
  const forfeit = terms.forfeit ?? GROUP_SETTINGS_COPY.noForfeitNext;
  const from = SEASON_ACTIONS_COPY.from(dayAndMonth(next.startsOn));
  return (
    <View style={{ gap: spacing.space1 }}>
      <Text variant="title" level={HEAD_LEVEL} accessibilityRole="header">
        {from}
      </Text>
      {ROWS.map(({ name, label, note }) => (
        <ListRow
          key={name}
          title={label}
          summary={howSet(terms.targets[name], note, owner)}
          trailing={
            <Text variant="title" level={VALUE_LEVEL}>
              {String(terms.targets[name].value)}
            </Text>
          }
          accessibilityLabel={`${from}, ${label}: ${terms.targets[name].value}`}
          onPress={owner ? () => onEdit({ kind: 'target', target: name, next: true }) : undefined}
        />
      ))}
      <ListRow
        title={forfeit}
        summary={owner ? GROUP_SETTINGS_COPY.tapToChange : GROUP_SETTINGS_COPY.forfeit}
        onPress={owner ? () => onEdit({ kind: 'forfeit', next: true }) : undefined}
      />
    </View>
  );
}
