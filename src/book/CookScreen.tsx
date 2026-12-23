// "What can I cook from this?" (PRD-004 US-415; routes.cookFromPhoto), on Coaches's stack: a photo
// of the fridge or a cupboard from the camera or the system's picker (src/photos: the photos
// consent first, made small, its place and time taken out), how long, how many it serves and what
// to avoid, then Chef's recipe whole, as any draft of Chef's is shown (AskScreen.tsx). "Ask again"
// goes back to the choices with the same photo. Only while the server lets Chef look at a photo;
// otherwise the screen goes back to Recipes. The app works out no number from the picture.

import { Redirect } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { useApiClient } from '../app-state/session';
import { COACH_NAME } from '../coaches/strings';
import { useFormWidth } from '../layout/use-layout';
import { routes } from '../navigation/routes';
import { useGoBack } from '../navigation/use-go-back';
import { FlowScreen } from '../onboarding/FlowScreen';
import { useMe, useRefreshPerson } from '../onboarding/use-me';
import { needsPhotoConsent } from '../photos/add-photo';
import { AddPhotoPanel } from '../photos/AddPhotoSheet';
import { uploadPhoto } from '../photos/api';
import type { PhotoDraft } from '../photos/draft';
import { LocalPreview } from '../photos/LocalPreview';
import { PhotoConsentStep } from '../photos/PhotoConsentStep';
import { usePhotoDraft } from '../photos/use-photo-draft';
import { useTokens } from '../styles/theme';
import { Button, Text, TextField } from '../ui';
import { FIRST_PHOTO, RECIPE_MINUTES, type PhotoChoices } from './ask';
import { Choice, Serves } from './AskForm';
import { AskStatus, ShownDraft } from './AskScreen';
import type { Recipe, Workout } from './content';
import { useChefPhotos } from './CookEntry';
import { photoSender } from './photo-ask';
import { ASK_COPY, COOK_COPY } from './strings';
import { useDraft } from './use-draft';

const PREVIEW_MOST_HEIGHT = 280;
const CHEF = COACH_NAME.chef;

function Picked({ photo, onAnother, busy }: PickedProps) {
  const { spacing } = useTokens();
  const width = useFormWidth();
  return (
    <View style={{ gap: spacing.space2 }}>
      <LocalPreview
        uri={photo.photo.previewUri}
        label={COOK_COPY.photo}
        width={width - 2 * spacing.space4}
        maxHeight={PREVIEW_MOST_HEIGHT}
        size={photo.photo}
      />
      <Button
        label={COOK_COPY.another}
        variant="ghost"
        onPress={onAnother}
        disabled={busy}
        fullWidth
      />
    </View>
  );
}

type PickedProps = Readonly<{ photo: PhotoDraft; onAnother: () => void; busy: boolean }>;

function Picks({ choices, onChange, onSubmit }: PicksProps) {
  return (
    <>
      <Choice
        title={ASK_COPY.howLong}
        options={RECIPE_MINUTES}
        value={choices.minutes}
        words={ASK_COPY.minutes}
        onChange={(minutes) => onChange({ ...choices, minutes })}
      />
      <Serves value={choices.serves} onChange={(serves) => onChange({ ...choices, serves })} />
      <TextField
        label={ASK_COPY.avoid}
        value={choices.avoid}
        onChangeText={(avoid) => onChange({ ...choices, avoid })}
        helper={ASK_COPY.avoidHelper}
        onSubmitEditing={onSubmit}
      />
    </>
  );
}

type PicksProps = Readonly<{
  choices: PhotoChoices;
  onChange: (choices: PhotoChoices) => void;
  onSubmit: () => void;
}>;

/** The photo, the choices and Chef's draft of it. */
function useCook() {
  const client = useApiClient();
  const me = useMe().data;
  const refreshPerson = useRefreshPerson();
  const [photo, setPhoto] = usePhotoDraft();
  const [choices, setChoices] = useState<PhotoChoices>(FIRST_PHOTO);
  const draft = useDraft<Workout | Recipe>('recipe');
  const { state, ask, putAside } = draft;
  const photoId = useMemo(
    () => photo && photoSender(photo, (bytes, key) => uploadPhoto(client, bytes, key)),
    [photo, client],
  );
  const personChanged = state.kind === 'failed' && state.personChanged === true;
  useEffect(() => {
    if (personChanged) void refreshPerson();
  }, [personChanged, refreshPerson]);
  return {
    photo,
    choices,
    setChoices,
    draft,
    needsConsent: me !== undefined && needsPhotoConsent(me),
    send: () => photoId && ask({ kind: 'photo', choices, photoId }),
    /** Another photo: what was said of the last one goes with it. */
    pick: (next: PhotoDraft | null) => {
      setPhoto(next);
      putAside();
    },
  };
}

/** The photo first; the photos consent where the server asks for it; then the choices. */
function Steps({ cook, onLeave }: StepsProps) {
  const { spacing } = useTokens();
  const { photo, draft } = cook;
  if (photo === null) return <AddPhotoPanel onClose={onLeave} onDraft={cook.pick} />;
  if (cook.needsConsent) {
    return <PhotoConsentStep onAgreed={draft.putAside} onClose={onLeave} />;
  }
  const busy = draft.state.kind === 'asking';
  return (
    <View style={{ gap: spacing.space5 }}>
      <Picked photo={photo} onAnother={() => cook.pick(null)} busy={busy} />
      <Picks
        choices={cook.choices}
        onChange={cook.setChoices}
        onSubmit={() => {
          if (!busy) void cook.send();
        }}
      />
      <AskStatus draft={draft} coach={CHEF} kind="recipe" />
    </View>
  );
}

function SendToChef({ cook }: Pick<StepsProps, 'cook'>) {
  const busy = cook.draft.state.kind === 'asking';
  return <Button label={ASK_COPY.send(CHEF)} onPress={cook.send} busy={busy} fullWidth />;
}

type StepsProps = Readonly<{ cook: ReturnType<typeof useCook>; onLeave: () => void }>;

export function CookScreen() {
  const onLeave = useGoBack(routes.recipes);
  const offered = useChefPhotos();
  const cook = useCook();
  const { spacing } = useTokens();
  const { state, putAside } = cook.draft;
  if (!offered) return <Redirect href={routes.recipes} />;
  const shown = state.kind === 'shown' ? state.content : null;
  const asks = shown === null && cook.photo !== null && !cook.needsConsent;
  return (
    <FlowScreen
      title={COOK_COPY.title}
      lead={shown === null ? COOK_COPY.lead : undefined}
      backFallback={routes.recipes}
      footer={asks ? <SendToChef cook={cook} /> : null}
    >
      {shown === null ? (
        <View style={{ gap: spacing.space4 }}>
          <Text level={4} tone="muted">
            {COOK_COPY.goesTo}
          </Text>
          <Steps cook={cook} onLeave={onLeave} />
        </View>
      ) : (
        <ShownDraft content={shown} coach={CHEF} focus={null} onAgain={putAside} />
      )}
    </FlowScreen>
  );
}
