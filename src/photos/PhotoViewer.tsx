// A photo full screen (US-209): over everything, as wide as the screen, its shape kept, with Close
// and the person's own words for it under it when they gave some. Android's back closes it.

import X from 'lucide-react-native/icons/x';
import { Modal, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTokens } from '../styles/theme';
import { IconButton, Text } from '../ui';
import { PhotoImage } from './PhotoImage';
import type { Size } from './size';
import { PHOTO_COPY } from './strings';

export type PhotoViewerProps = Readonly<{
  visible: boolean;
  onClose: () => void;
  id: string;
  label: string;
  /** The person's own words for it, shown under it; null for none. */
  alt: string | null;
  size: Size;
}>;

export function PhotoViewer({ visible, onClose, id, label, alt, size }: PhotoViewerProps) {
  const { colours, spacing } = useTokens();
  const window = useWindowDimensions();
  return (
    <Modal
      visible={visible}
      onRequestClose={onClose}
      animationType="fade"
      transparent={false}
      // a Modal is portrait only unless told: an iPad may lie on its side
      supportedOrientations={[
        'portrait',
        'portrait-upside-down',
        'landscape-left',
        'landscape-right',
      ]}
    >
      <SafeAreaView style={[styles.grow, { backgroundColor: colours.background }]}>
        <View style={[styles.bar, { padding: spacing.space2 }]}>
          <IconButton icon={X} accessibilityLabel={PHOTO_COPY.close} onPress={onClose} />
        </View>
        <View style={[styles.grow, styles.centre, { gap: spacing.space3 }]}>
          {visible ? (
            <PhotoImage
              id={id}
              label={label}
              size={size}
              width={window.width}
              maxHeight={window.height * 0.75}
            />
          ) : null}
          {alt === null ? null : (
            <Text level={4} style={{ paddingHorizontal: spacing.space4 }}>
              {alt}
            </Text>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', justifyContent: 'flex-end' },
});
