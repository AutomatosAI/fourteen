// The message box (C-14, C-10, Components 2): the field ("Message {name}") and Send, and Add a
// photo where the screen offers one (US-209: the group chat; Chef's thread while the server lets
// Chef read pictures). The text is the caller's: a refusal never empties it, and only a send the
// caller says went clears it. A photo attached may go without words. What a screen adds above the
// field (the mention list, a refusal's words, the photo's preview) comes in as children. It is the
// top of the bar at the foot, the same bar as the tabs' (ui/foot-shelf.ts).

import ImagePlus from 'lucide-react-native/icons/image-plus';
import SendHorizontal from 'lucide-react-native/icons/send-horizontal';
import type { ReactNode } from 'react';
import { StyleSheet, View, type TextInputProps } from 'react-native';

import { PHOTO_COPY } from '../photos/strings';
import type { PlaceName } from '../places/tabs';
import { useTokens } from '../styles/theme';
import { IconButton, TextField } from '../ui';
import { Foot } from '../ui/Foot';
import { useHoldShelf } from '../ui/use-foot-shelf';
import { THREAD_COPY } from './strings';

/** The most a message holds (docs/api.md: 2,000 characters). */
export const MESSAGE_MOST = 2_000;

export type ComposerProps = {
  /** The place whose tab bar this box sits on. */
  readonly place: PlaceName;
  readonly placeholder: string;
  readonly value: string;
  readonly onChangeText: (text: string) => void;
  readonly onSend: () => void;
  readonly busy?: boolean;
  readonly onSelectionChange?: TextInputProps['onSelectionChange'];
  readonly children?: ReactNode;
  /** Add a photo: the button shows only when the screen offers it. */
  readonly onAddPhoto?: () => void;
  /** A photo is attached: Send works without words, and Add a photo steps aside. */
  readonly attached?: boolean;
  /** The most the field holds; MESSAGE_MOST unless the screen says less (a photo's caption). */
  readonly most?: number;
};

export function Composer(props: ComposerProps) {
  const { spacing } = useTokens();
  useHoldShelf(props.place);
  const empty = props.value.trim() === '' && props.attached !== true;
  return (
    <Foot style={{ gap: spacing.space2, paddingBottom: spacing.space3 }}>
      {props.children}
      <View style={[styles.row, { gap: spacing.space2 }]}>
        {props.onAddPhoto === undefined || props.attached === true ? null : (
          <IconButton
            icon={ImagePlus}
            accessibilityLabel={PHOTO_COPY.add}
            onPress={props.onAddPhoto}
            disabled={props.busy === true}
          />
        )}
        <View style={styles.grow}>
          <TextField
            label={props.placeholder}
            hideLabel
            placeholder={props.placeholder}
            value={props.value}
            onChangeText={props.onChangeText}
            onSelectionChange={props.onSelectionChange}
            maxLength={props.most ?? MESSAGE_MOST}
            multiline
          />
        </View>
        <IconButton
          icon={SendHorizontal}
          accessibilityLabel={THREAD_COPY.send}
          onPress={props.onSend}
          disabled={empty || props.busy === true}
        />
      </View>
    </Foot>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  grow: { flex: 1 },
});
