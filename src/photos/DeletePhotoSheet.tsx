// Delete the person's own photo (US-209): one confirm, then DELETE /v1/photos/{id}; a toast says
// it went, or that it did not and to try again.

import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, Sheet, Text, useToast } from '../ui';
import { DELETE_PHOTO_COPY, PHOTO_COPY } from './strings';
import { useRemovePhoto } from './use-remove-photo';

const LINE_LEVEL = 4;

export type DeletePhotoSheetProps = Readonly<{
  visible: boolean;
  photoId: string;
  onClose: () => void;
  onDeleted: () => void;
}>;

export function DeletePhotoSheet({ visible, photoId, onClose, onDeleted }: DeletePhotoSheetProps) {
  const { spacing } = useTokens();
  const toast = useToast();
  const remove = useRemovePhoto();
  const onDelete = () =>
    remove.mutate(photoId, {
      onSuccess: () => {
        toast.show(PHOTO_COPY.deleted);
        onDeleted();
        onClose();
      },
      onError: () => toast.show(PHOTO_COPY.deleteFailed),
    });
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
        <Text variant="title" level={3} accessibilityRole="header">
          {DELETE_PHOTO_COPY.title}
        </Text>
        <Text level={LINE_LEVEL} tone="muted">
          {DELETE_PHOTO_COPY.body}
        </Text>
        <Button
          label={DELETE_PHOTO_COPY.confirm}
          onPress={onDelete}
          busy={remove.isPending}
          fullWidth
        />
        <Button label={DELETE_PHOTO_COPY.cancel} variant="ghost" onPress={onClose} fullWidth />
      </View>
    </Sheet>
  );
}
