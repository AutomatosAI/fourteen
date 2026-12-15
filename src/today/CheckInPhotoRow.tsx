// Today's check-in and its photo (US-209), while today still takes a check-in: Add a photo (the
// sheet, then its preview, its words and Add to check-in) or, for a photo this phone added this
// session, Remove photo. A photo added another time is not known here; adding one replaces it
// (PUT /v1/check-ins/{date}/photo).

import ImagePlus from 'lucide-react-native/icons/image-plus';
import { useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';

import { useApiClient } from '../app-state/session';
import { AddPhotoSheet } from '../photos/AddPhotoSheet';
import { attachToCheckIn, detachFromCheckIn, sessionDayPhotos } from '../photos/check-in-photos';
import { photoRefusalWords } from '../photos/draft';
import { PhotoDraftCard } from '../photos/PhotoDraftCard';
import { useDraft } from '../photos/use-draft';
import { PHOTO_COPY } from '../photos/strings';
import { useTokens } from '../styles/theme';
import { Button, useToast } from '../ui';

function useDayPhoto(date: string) {
  const store = sessionDayPhotos();
  const photos = useSyncExternalStore(store.subscribe, store.get, store.get);
  return photos[date];
}

export function CheckInPhotoRow({ date }: { readonly date: string }) {
  const { spacing } = useTokens();
  const client = useApiClient();
  const toast = useToast();
  const held = useDayPhoto(date);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useDraft();
  const [busy, setBusy] = useState(false);
  const run = (work: Promise<unknown>, done: string, failed: (error: unknown) => string) => {
    setBusy(true);
    work
      .then(() => {
        setDraft(null);
        toast.show(done);
      })
      .catch((error: unknown) => toast.show(failed(error)))
      .finally(() => setBusy(false));
  };
  if (held !== undefined && draft === null) {
    const onRemove = () =>
      run(detachFromCheckIn(client, date), PHOTO_COPY.takenOff, () => PHOTO_COPY.takeOffFailed);
    return (
      <Button label={PHOTO_COPY.takeOff} variant="ghost" size="sm" onPress={onRemove} busy={busy} />
    );
  }
  if (draft !== null) {
    const onAttach = () =>
      run(attachToCheckIn(client, date, draft), PHOTO_COPY.sent, (error) =>
        photoRefusalWords(error),
      );
    return (
      <View style={{ gap: spacing.space2 }}>
        <PhotoDraftCard
          draft={draft}
          onChange={setDraft}
          onRemove={() => setDraft(null)}
          disabled={busy}
        />
        <Button
          label={PHOTO_COPY.attach}
          variant="outline"
          onPress={onAttach}
          busy={busy}
          fullWidth
        />
      </View>
    );
  }
  return (
    <>
      <Button
        label={PHOTO_COPY.add}
        icon={ImagePlus}
        variant="ghost"
        size="sm"
        onPress={() => setAdding(true)}
      />
      <AddPhotoSheet
        visible={adding}
        onClose={() => setAdding(false)}
        onDraft={(picked) => {
          setDraft(picked);
          setAdding(false);
        }}
      />
    </>
  );
}
