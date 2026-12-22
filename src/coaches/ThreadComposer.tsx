// A private thread's message box (C-14; US-113): the field and Send, a refusal's words with Try
// again where it helps, and in Chef's thread, while the server lets Chef read a picture
// (photo-turn.ts, US-209), Add a photo: the sheet, then the photo's preview, its words and Remove
// above the field.

import { useState } from 'react';
import { View } from 'react-native';

import { useMe } from '../onboarding/use-me';
import { AddPhotoSheet } from '../photos/AddPhotoSheet';
import type { PhotoDraft } from '../photos/draft';
import { PhotoDraftCard } from '../photos/PhotoDraftCard';
import { useTokens } from '../styles/theme';
import { Button, Text, useAnnounce } from '../ui';
import type { Coach } from './coaches';
import { Composer } from './Composer';
import { takesPhotos } from './photo-turn';
import type { Refusal } from './refusals';
import { THREAD_COPY } from './strings';

const LINE_LEVEL = 5;

export type ThreadComposerProps = Readonly<{
  coach: Coach;
  name: string;
  text: string;
  onChangeText: (text: string) => void;
  onSend: (text: string) => void;
  busy: boolean;
  refusal: Refusal | null;
  draft: PhotoDraft | null;
  onDraft: (draft: PhotoDraft | null) => void;
  sending: boolean;
}>;

function RefusalLine({ refusal, onRetry, canRetry }: RefusalLineProps) {
  const { spacing } = useTokens();
  useAnnounce(refusal.words);
  return (
    <View style={{ gap: spacing.space2 }} accessibilityLiveRegion="polite">
      <Text level={LINE_LEVEL} tone="danger">
        {refusal.words}
      </Text>
      {refusal.tryAgain ? (
        <Button
          label={THREAD_COPY.tryAgain}
          variant="outline"
          size="sm"
          onPress={onRetry}
          disabled={!canRetry}
        />
      ) : null}
    </View>
  );
}

type RefusalLineProps = Readonly<{ refusal: Refusal; onRetry: () => void; canRetry: boolean }>;

export function ThreadComposer(props: ThreadComposerProps) {
  const { draft, onDraft, refusal } = props;
  const photos = takesPhotos(props.coach, useMe().data?.capabilities.chefPhotos ?? false);
  const [adding, setAdding] = useState(false);
  const send = () => props.onSend(props.text);
  return (
    <>
      <AddPhotoSheet
        visible={adding}
        onClose={() => setAdding(false)}
        onDraft={(picked) => {
          onDraft(picked);
          setAdding(false);
        }}
      />
      <Composer
        place="coaches"
        placeholder={THREAD_COPY.messageTo(props.name)}
        value={props.text}
        onChangeText={props.onChangeText}
        onSend={send}
        busy={props.busy}
        onAddPhoto={photos && draft === null ? () => setAdding(true) : undefined}
      >
        {draft === null ? null : (
          <PhotoDraftCard
            draft={draft}
            onChange={onDraft}
            onRemove={() => onDraft(null)}
            disabled={props.sending}
          />
        )}
        {refusal === null ? null : (
          <RefusalLine refusal={refusal} onRetry={send} canRetry={props.text.trim() !== ''} />
        )}
      </Composer>
    </>
  );
}
