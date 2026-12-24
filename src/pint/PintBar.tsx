// The pint button on Today (C-08, C-09; US-115): "Thinking about a drink?" with who sees it ("Only
// you", asked of src/sharing like every other label, never written here), held at the foot of
// Today above the tab bar, so it is in reach without scrolling on the smallest phone. It opens the
// pint sheet, and so does the Pint button widget's link (link.ts), once. It is a key on the bar at
// the foot, the same bar as the tabs' (ui/foot-shelf.ts).

import Beer from 'lucide-react-native/icons/beer';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { Reading } from '../layout/Reading';
import { useWhoSees } from '../sharing/use-who-sees';
import { useRoles, useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import type { PlaceName } from '../places/tabs';
import { Text } from '../ui';
import { Foot } from '../ui/Foot';
import { KeyPress } from '../ui/KeyPress';
import { useHoldShelf } from '../ui/use-foot-shelf';
import { buttonPaint } from '../ui/variants';
import { opensPintSheet, PINT_SHEET_DONE } from './link';
import { PintSheet } from './PintSheet';
import { PINT_COPY } from './strings';

const ICON = 22;
const KEY_HEIGHT = 52;
/** The place whose bar this key sits on (src/places/tabs.ts). */
const PLACE: PlaceName = 'today';

export function PintBar() {
  const tokens = useTokens();
  const { radii, spacing } = tokens;
  const { dry } = useRoles();
  const [open, setOpen] = useState(false);
  const seen = useWhoSees();
  const router = useRouter();
  const asked = opensPintSheet(useLocalSearchParams());
  useEffect(() => {
    if (!asked) return;
    setOpen(true);
    router.setParams(PINT_SHEET_DONE);
  }, [asked, router]);
  useHoldShelf(PLACE);
  return (
    <Foot style={{ paddingBottom: spacing.space2 }}>
      <Reading width="form">
        <KeyPress
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={PINT_COPY.button}
          face={(pressed) => {
            const { color: _ink, ...tone } = buttonPaint(tokens, 'outline', { pressed });
            return [
              styles.key,
              {
                gap: spacing.space3,
                paddingHorizontal: spacing.space5,
                paddingVertical: spacing.space2,
                borderRadius: radii.full,
              },
              tone,
            ];
          }}
        >
          {() => (
            <>
              <Beer size={ICON} color={dry} strokeWidth={2} />
              <Text level={1} weight={600} style={styles.grow}>
                {PINT_COPY.button}
              </Text>
              <WhoSees seen={seen('today.pint')} />
            </>
          )}
        </KeyPress>
      </Reading>
      <PintSheet visible={open} onClose={() => setOpen(false)} />
    </Foot>
  );
}

const styles = StyleSheet.create({
  key: { flexDirection: 'row', alignItems: 'center', minHeight: KEY_HEIGHT, borderWidth: 1 },
  grow: { flex: 1 },
});
