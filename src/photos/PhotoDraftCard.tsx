// A picked photo before it is sent (US-209): the redrawn photo itself (the new file, never the one
// picked), the person's own words for it (optional: what VoiceOver reads to the group), and
// Remove. Its words are kept on the draft (draft.ts withAlt).

import X from 'lucide-react-native/icons/x';
import { StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { IconButton, TextField } from '../ui';
import { withAlt, type PhotoDraft } from './draft';
import { photoLabel } from './labels';
import { LocalPreview } from './LocalPreview';
import { ALT_MOST } from './schemas';
import { PHOTO_COPY } from './strings';

/** The preview's width: small, beside the words. */
export const PREVIEW_WIDTH = 96;
const PREVIEW_MOST_HEIGHT = 128;

export type PhotoDraftCardProps = Readonly<{
  draft: PhotoDraft;
  onChange: (draft: PhotoDraft) => void;
  onRemove: () => void;
  disabled?: boolean;
}>;

export function PhotoDraftCard({
  draft,
  onChange,
  onRemove,
  disabled = false,
}: PhotoDraftCardProps) {
  const { spacing } = useTokens();
  return (
    <View style={[styles.row, { gap: spacing.space3 }]}>
      <View style={{ gap: spacing.space1 }}>
        <LocalPreview
          uri={draft.photo.previewUri}
          label={photoLabel(draft.alt, { name: null, you: true })}
          width={PREVIEW_WIDTH}
          maxHeight={PREVIEW_MOST_HEIGHT}
          size={draft.photo}
        />
        <IconButton
          icon={X}
          accessibilityLabel={PHOTO_COPY.remove}
          onPress={onRemove}
          size="sm"
          disabled={disabled}
        />
      </View>
      <View style={styles.grow}>
        <TextField
          label={PHOTO_COPY.altLabel}
          placeholder={PHOTO_COPY.altPlaceholder}
          value={draft.alt}
          onChangeText={(alt) => onChange(withAlt(draft, alt))}
          maxLength={ALT_MOST}
          disabled={disabled}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  grow: { flex: 1 },
});
