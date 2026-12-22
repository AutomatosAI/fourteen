// Settings' rows for the person's data (US-117, US-119, US-120): "What the group sees", "Step back"
// (US-302, src/sharing: only from a server that has it), "Count me in Fourteen's totals" (PRD-004
// US-417, src/counting: only from a server that counts), "Blocked people" (only while there are
// any, from GET /v1/blocks) and, last on the screen, "Delete all my data", a destructive row drawn
// in the danger tone.

import { useRouter } from 'expo-router';
import Eye from 'lucide-react-native/icons/eye';
import UserX from 'lucide-react-native/icons/user-x';
import { Pressable, StyleSheet } from 'react-native';

import { useBlocks } from '../blocks/use-blocks';
import { BLOCK_COPY } from '../blocks/strings';
import { CountingRow } from '../counting/CountingRow';
import { ERASE_COPY } from '../erase/strings';
import { routes } from '../navigation/routes';
import { StepBackRow } from '../sharing/StepBackRow';
import { SHARING_COPY } from '../sharing/strings';
import { useTokens } from '../styles/theme';
import { ListRow, Section, Text } from '../ui';
import { MIN_TOUCH } from '../ui/paint';
import { cardPaint } from '../ui/variants';
import { SETTINGS_COPY } from './strings';

export function PrivacySection() {
  const router = useRouter();
  const blocked = useBlocks().data ?? [];
  return (
    <Section title={SETTINGS_COPY.privacy}>
      <ListRow
        title={SHARING_COPY.row}
        summary={SHARING_COPY.rowSummary}
        icon={Eye}
        onPress={() => router.push(routes.sharing)}
      />
      <StepBackRow />
      <CountingRow />
      {blocked.length === 0 ? null : (
        <ListRow
          title={BLOCK_COPY.row}
          summary={BLOCK_COPY.rowSummary(blocked.length)}
          icon={UserX}
          onPress={() => router.push(routes.blocked)}
        />
      )}
    </Section>
  );
}

/** "Delete all my data": the destructive row, last. */
export function DeleteAllRow() {
  const router = useRouter();
  const { colours, radii, spacing } = useTokens();
  return (
    <Pressable
      onPress={() => router.push(routes.deleteAll)}
      accessibilityRole="button"
      accessibilityLabel={ERASE_COPY.row}
      style={({ pressed }) => [
        styles.row,
        { paddingVertical: spacing.space3, borderRadius: radii.control },
        pressed ? { backgroundColor: cardPaint(colours, true).backgroundColor } : null,
      ]}
    >
      <Text variant="title" level={5} tone="danger">
        {ERASE_COPY.row}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: MIN_TOUCH, justifyContent: 'center' },
});
