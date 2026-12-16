// What the group sees (US-117), pushed on Me's stack from Settings: three switches on GET and PUT
// /v1/me/sharing. "Check-ins" and "Dry days" each show what a friend sees under them (preview.ts);
// while either is off, the line that the person is off the score board and cannot hold the crown.
// "Tell the group when I check in" sends nothing while Check-ins is off, and says so. Each group has
// its own switches (PRD-003 US-301): with several, the switcher under the title names the group
// they are for and changes it (src/group/GroupSwitcher.tsx).

import { View } from 'react-native';

import { GroupSwitcher } from '../group/GroupSwitcher';
import { routes } from '../navigation/routes';
import { useMe } from '../onboarding/use-me';
import { TAB_SCREEN_EDGES } from '../shell/tabs';
import { useTokens } from '../styles/theme';
import { useToday } from '../today/use-today';
import { Card, ErrorState, Header, LoadingState, Screen, SwitchRow, Text } from '../ui';
import { useSaveSharing, useSharing } from './use-sharing';
import { checkInPreview, dryDaysPreview, scoreBoardNote, type PreviewInput } from './preview';
import type { Sharing } from './schemas';
import { SHARING_COPY } from './strings';

const LINE_LEVEL = 4;

function Preview({ line }: { readonly line: string }) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space1, paddingBottom: spacing.space2 }}>
      <Text variant="eyebrow" tone="muted">
        {SHARING_COPY.friendSees}
      </Text>
      <Text level={LINE_LEVEL}>{line}</Text>
    </View>
  );
}

function Switches({ sharing }: { readonly sharing: Sharing }) {
  const { spacing } = useTokens();
  const save = useSaveSharing();
  const me = useMe().data;
  const today = useToday().data;
  const input: PreviewInput = {
    name: me?.displayName ?? null,
    seasonDays: today?.dry.seasonDays ?? null,
  };
  const change = (next: Partial<Sharing>) => save.mutate({ ...sharing, ...next });
  const note = scoreBoardNote(sharing.checkIns, sharing.dryDays);
  return (
    <View style={{ gap: spacing.space3 }}>
      <Card>
        <SwitchRow
          title={SHARING_COPY.checkIns}
          detail={SHARING_COPY.checkInsDetail}
          value={sharing.checkIns}
          onChange={(checkIns) => change({ checkIns })}
        />
        <Preview line={checkInPreview(sharing.checkIns, input)} />
        <SwitchRow
          title={SHARING_COPY.dryDays}
          detail={SHARING_COPY.dryDaysDetail}
          value={sharing.dryDays}
          onChange={(dryDays) => change({ dryDays })}
        />
        <Preview line={dryDaysPreview(sharing.dryDays, input)} />
        {note === null ? null : (
          <Text level={LINE_LEVEL} tone="muted">
            {note}
          </Text>
        )}
      </Card>
      <Card>
        <SwitchRow
          title={SHARING_COPY.tellOnCheckIn}
          detail={SHARING_COPY.tellOnCheckInDetail}
          note={sharing.checkIns ? null : SHARING_COPY.tellNeedsCheckIns}
          value={sharing.tellOnCheckIn}
          onChange={(tellOnCheckIn) => change({ tellOnCheckIn })}
        />
      </Card>
    </View>
  );
}

export function SharingScreen() {
  const { spacing } = useTokens();
  const query = useSharing();
  return (
    <Screen scroll edges={TAB_SCREEN_EDGES}>
      <Header title={SHARING_COPY.title} backFallback={routes.settings} />
      <GroupSwitcher />
      <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
        <Text level={LINE_LEVEL} tone="muted">
          {SHARING_COPY.intro}
        </Text>
        {query.data !== undefined ? (
          <Switches sharing={query.data} />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <LoadingState label={SHARING_COPY.loading} />
        )}
      </View>
    </Screen>
  );
}
