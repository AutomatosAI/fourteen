// Add a photo (US-209): Take a photo, Choose one, or Cancel; a person who agreed before photos is
// first asked only about the lines photos add (PhotoConsentStep). The photo picked is redrawn
// (prepare.ts) before the sheet hands it on as a draft; a refusal is one plain line in the sheet.
// AddPhotoPanel is the same steps for a sheet already open (Check in).

import { randomUUID } from 'expo-crypto';
import Camera from 'lucide-react-native/icons/camera';
import ImageIcon from 'lucide-react-native/icons/image';
import { useState } from 'react';
import { View } from 'react-native';

import { useMe } from '../onboarding/use-me';
import { useTokens } from '../styles/theme';
import { Button, Sheet, Text, useAnnounce } from '../ui';
import { addPhoto, needsPhotoConsent, type AddPorts } from './add-photo';
import type { PhotoDraft } from './draft';
import { PhotoConsentStep } from './PhotoConsentStep';
import { pickPhoto, type PickSource } from './picker';
import { preparePhoto } from './prepare';
import { PHOTO_COPY } from './strings';

const LINE_LEVEL = 4;

const PORTS: AddPorts = Object.freeze({
  pick: pickPhoto,
  prepare: preparePhoto,
  newKey: randomUUID,
});

export type AddPhotoSheetProps = Readonly<{
  visible: boolean;
  onClose: () => void;
  onDraft: (draft: PhotoDraft) => void;
}>;

function Choose({ onClose, onDraft }: Omit<AddPhotoSheetProps, 'visible'>) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useAnnounce(busy ? PHOTO_COPY.preparing : problem);
  const pick = (source: PickSource) => {
    setBusy(true);
    setProblem(null);
    void addPhoto(source, PORTS).then((outcome) => {
      setBusy(false);
      if (outcome.kind === 'draft') onDraft(outcome.draft);
      if (outcome.kind === 'problem') setProblem(outcome.words);
    });
  };
  return (
    <>
      <Text variant="title" level={3} accessibilityRole="header">
        {PHOTO_COPY.add}
      </Text>
      {busy ? (
        <Text level={LINE_LEVEL} tone="muted">
          {PHOTO_COPY.preparing}
        </Text>
      ) : null}
      {problem === null ? null : (
        <Text level={LINE_LEVEL} tone="danger" accessibilityLiveRegion="polite">
          {problem}
        </Text>
      )}
      <Button
        label={PHOTO_COPY.take}
        icon={Camera}
        onPress={() => pick('camera')}
        disabled={busy}
        fullWidth
      />
      <Button
        label={PHOTO_COPY.choose}
        icon={ImageIcon}
        variant="secondary"
        onPress={() => pick('library')}
        disabled={busy}
        fullWidth
      />
      <Button label={PHOTO_COPY.cancel} variant="ghost" onPress={onClose} fullWidth />
    </>
  );
}

/** The steps without the sheet: a sheet already open (Check in) draws them in place. */
export function AddPhotoPanel({ onClose, onDraft }: Omit<AddPhotoSheetProps, 'visible'>) {
  const me = useMe();
  const [agreedHere, setAgreedHere] = useState(false);
  const asking = me.data !== undefined && needsPhotoConsent(me.data) && !agreedHere;
  if (asking) return <PhotoConsentStep onAgreed={() => setAgreedHere(true)} onClose={onClose} />;
  return <Choose onClose={onClose} onDraft={onDraft} />;
}

function Body({ onClose, onDraft }: Omit<AddPhotoSheetProps, 'visible'>) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
      <AddPhotoPanel onClose={onClose} onDraft={onDraft} />
    </View>
  );
}

export function AddPhotoSheet({ visible, onClose, onDraft }: AddPhotoSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      {visible ? <Body onClose={onClose} onDraft={onDraft} /> : null}
    </Sheet>
  );
}
