// The league's code for the owner of the group that runs it (PRD-004 US-408): the six characters,
// what they are for, Share (the phone's share sheet, as text) and Copy code. The server gives it to
// nobody else, and gives none once another team could not join by it; then nothing is drawn.

import Copy from 'lucide-react-native/icons/copy';
import Share2 from 'lucide-react-native/icons/share-2';
import { View } from 'react-native';

import { copyCode } from '../group/copy-code';
import { InviteCode } from '../group/InviteCode';
import { useTokens } from '../styles/theme';
import { Button, Card, Text, useToast } from '../ui';
import { shareLeagueCode } from './share-code';
import { LEAGUE_OWNER_COPY } from './strings';

export function LeagueCode({ name, code }: { readonly name: string; readonly code: string }) {
  const { spacing } = useTokens();
  const toast = useToast();
  const share = async () => {
    if (!(await shareLeagueCode(name, code))) toast.show(LEAGUE_OWNER_COPY.shareFailed);
  };
  const copy = async () => {
    const done = await copyCode(code);
    toast.show(done ? LEAGUE_OWNER_COPY.copied : LEAGUE_OWNER_COPY.copyFailed);
  };
  return (
    <Card>
      <View style={{ gap: spacing.space3 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {LEAGUE_OWNER_COPY.codeTitle}
        </Text>
        <InviteCode code={code} label={LEAGUE_OWNER_COPY.codeLabel(code)} />
        <Text level={4} tone="muted">
          {LEAGUE_OWNER_COPY.codeNote}
        </Text>
        <Button
          label={LEAGUE_OWNER_COPY.share}
          icon={Share2}
          onPress={() => void share()}
          fullWidth
        />
        <Button
          label={LEAGUE_OWNER_COPY.copy}
          icon={Copy}
          variant="outline"
          onPress={() => void copy()}
          fullWidth
        />
      </View>
    </Card>
  );
}
