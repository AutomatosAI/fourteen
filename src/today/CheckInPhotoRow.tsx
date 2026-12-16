// Today's check-in and its photo (US-209), while today still takes a check-in: Add a photo (the
// sheet, then its preview, its words and Add to check-in) or, while the check-in carries one
// (GET /v1/today `checkInPhoto`), Remove photo. Today is read again after either. Both are about
// the group on screen's Today (PRD-003 US-301): the photo goes to that group only.

import ImagePlus from 'lucide-react-native/icons/image-plus';
import { useState } from 'react';
import { View } from 'react-native';

import { useGroupClient } from '../group/use-on-screen';
import { AddPhotoSheet } from '../photos/AddPhotoSheet';
import { removeCheckInPhoto } from '../photos/api';
import { attachToCheckIn } from '../photos/check-in-photos';
import { photoRefusalWords } from '../photos/draft';
import { PhotoDraftCard } from '../photos/PhotoDraftCard';
import { usePhotoDraft } from '../photos/use-photo-draft';
import { PHOTO_COPY } from '../photos/strings';
import { useTokens } from '../styles/theme';
import { Button, useToast } from '../ui';
import { useRefreshDays } from './use-today';

export type CheckInPhotoRowProps = Readonly<{
  /** Today's date in the group's zone. */
  date: string;
  /** Whether today's check-in carries a photo. */
  has: boolean;
}>;

export function CheckInPhotoRow({ date, has }: CheckInPhotoRowProps) {
  const { spacing } = useTokens();
  const { client } = useGroupClient();
  const toast = useToast();
  const refresh = useRefreshDays();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = usePhotoDraft();
  const [busy, setBusy] = useState(false);
  const run = (work: Promise<unknown>, done: string, failed: (error: unknown) => string) => {
    setBusy(true);
    work
      .then(refresh)
      .then(() => {
        setDraft(null);
        toast.show(done);
      })
      .catch((error: unknown) => toast.show(failed(error)))
      .finally(() => setBusy(false));
  };
  if (has && draft === null) {
    const onRemove = () =>
      run(removeCheckInPhoto(client, date), PHOTO_COPY.takenOff, () => PHOTO_COPY.takeOffFailed);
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
