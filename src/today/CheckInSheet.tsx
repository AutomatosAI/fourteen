// Check in by hand (C-13; US-107): the type, the start on the phone's clock and the length, then
// what the group will see ("self-reported"). Only a session that has finished can be sent
// (check-in.ts); if the server still refuses, the sheet says why in words (refusals.ts). Sent
// once, with source "manual"; the server names the day. A photo may go with it (US-209): picked in
// the sheet, put on the check-in once the server has it (on the day the server named); if only the
// photo fails, the check-in stands and a toast says why (Week offers Add a photo again). The
// check-in goes to every group of the person's; the photo to one (PRD-003 US-301): with several, a
// line names it (the group on screen to start with) and Change picks another.

import ImagePlus from 'lucide-react-native/icons/image-plus';
import Minus from 'lucide-react-native/icons/minus';
import Plus from 'lucide-react-native/icons/plus';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { GroupChoice, useGroupChoice } from '../group/GroupChoice';
import { useGroupClient } from '../group/use-on-screen';
import { useOneAtATime } from '../lib/one-at-a-time';
import { useMe } from '../onboarding/use-me';
import { AddPhotoPanel } from '../photos/AddPhotoSheet';
import { attachToCheckIn } from '../photos/check-in-photos';
import { photoRefusalWords, type PhotoDraft } from '../photos/draft';
import { PhotoDraftCard } from '../photos/PhotoDraftCard';
import { usePhotoDraft } from '../photos/use-photo-draft';
import { PHOTO_COPY } from '../photos/strings';
import { useTokens } from '../styles/theme';
import { Button, IconButton, Pill, Sheet, Text, useAnnounce, useToast } from '../ui';
import * as model from './check-in';
import { checkInRefusalWords } from './refusals';
import { CHECK_IN_TYPES } from './schemas';
import { CHECK_IN_COPY } from './strings';
import { useCheckIn, useRefreshDays } from './use-today';

const LINE_LEVEL = 4;

export type CheckInSheetProps = {
  readonly visible: boolean;
  readonly onClose: () => void;
  /** Today's checkInDays: the days the sheet offers, on the phone's clock (check-in.ts). */
  readonly checkInDays: readonly string[];
  readonly now: number;
};

type Stepper = Readonly<{
  words: string;
  less: string;
  more: string;
  onLess: () => void;
  onMore: () => void;
  canLess: boolean;
  canMore: boolean;
}>;

function StepRow(props: Stepper) {
  const { spacing } = useTokens();
  return (
    <View style={[styles.row, { gap: spacing.space3 }]}>
      <IconButton
        icon={Minus}
        accessibilityLabel={props.less}
        onPress={props.onLess}
        disabled={!props.canLess}
        variant="outline"
      />
      <Text level={3} weight={600} style={styles.grow}>
        {props.words}
      </Text>
      <IconButton
        icon={Plus}
        accessibilityLabel={props.more}
        onPress={props.onMore}
        disabled={!props.canMore}
        variant="outline"
      />
    </View>
  );
}

function SheetBody({
  onClose,
  now,
  bounds,
}: CheckInSheetProps & { readonly bounds: model.Bounds }) {
  const { spacing } = useTokens();
  const toast = useToast();
  const once = useOneAtATime();
  const name = useMe().data?.displayName ?? '';
  const photoGroup = useGroupChoice();
  const { client } = useGroupClient(photoGroup.groupId);
  const [draft, setDraft] = useState(() => model.firstDraft(bounds));
  const [photo, setPhoto] = usePhotoDraft();
  const [picking, setPicking] = useState(false);
  const [shown, setShown] = useState<string | undefined>();
  const send = useCheckIn();
  const refresh = useRefreshDays();
  const ready = model.finished(draft, bounds);
  // Each refusal is told once (VoiceOver), even when the same words come back on a second try.
  useAnnounce(shown, shown !== undefined, { occasion: send.submittedAt });
  const submit = () =>
    once((done) => {
      const session = model.sessionOf(draft);
      send.mutate(session, {
        onSuccess: (kept) => {
          toast.show(
            model.wasAdded(session, kept) ? CHECK_IN_COPY.checkedIn : CHECK_IN_COPY.already,
          );
          if (photo !== null) {
            attachToCheckIn(client, kept.date, photo)
              .then(refresh)
              .catch((error: unknown) => toast.show(photoRefusalWords(error)));
          }
          onClose();
        },
        onError: (error) => setShown(checkInRefusalWords(error)),
        onSettled: done,
      });
    });
  const typeWord = CHECK_IN_COPY.types[draft.type];
  if (picking) {
    const picked = (chosen: PhotoDraft) => {
      setPhoto(chosen);
      setPicking(false);
    };
    return (
      <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
        <AddPhotoPanel onClose={() => setPicking(false)} onDraft={picked} />
      </View>
    );
  }
  return (
    <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {CHECK_IN_COPY.title}
      </Text>
      <Text variant="eyebrow" tone="muted">
        {CHECK_IN_COPY.type}
      </Text>
      <View style={[styles.row, styles.wrap, { gap: spacing.space2 }]}>
        {CHECK_IN_TYPES.map((type) => (
          <Pill
            key={type}
            label={CHECK_IN_COPY.types[type]}
            selected={draft.type === type}
            onPress={() => setDraft(model.withType(draft, type))}
          />
        ))}
      </View>
      <Text variant="eyebrow" tone="muted">
        {CHECK_IN_COPY.howLong}
      </Text>
      <StepRow
        words={model.startWords(draft.startMs, now)}
        less={CHECK_IN_COPY.earlier}
        more={CHECK_IN_COPY.later}
        onLess={() => setDraft(model.earlier(draft, bounds))}
        onMore={() => setDraft(model.later(draft, bounds))}
        canLess={model.canEarlier(draft, bounds)}
        canMore={model.canLater(draft, bounds)}
      />
      <StepRow
        words={CHECK_IN_COPY.minutes(draft.minutes)}
        less={CHECK_IN_COPY.shorter}
        more={CHECK_IN_COPY.longer}
        onLess={() => setDraft(model.shorter(draft))}
        onMore={() => setDraft(model.longer(draft, bounds))}
        canLess={model.canShorter(draft)}
        canMore={model.canLonger(draft, bounds)}
      />
      <Text level={LINE_LEVEL} tone="muted">
        {CHECK_IN_COPY.groupWillSee}
      </Text>
      <Text level={LINE_LEVEL}>{CHECK_IN_COPY.preview(name, typeWord, draft.minutes)}</Text>
      {photo === null ? (
        <Button
          label={PHOTO_COPY.add}
          icon={ImagePlus}
          variant="ghost"
          onPress={() => setPicking(true)}
        />
      ) : (
        <>
          <PhotoDraftCard draft={photo} onChange={setPhoto} onRemove={() => setPhoto(null)} />
          <GroupChoice groupId={photoGroup.groupId} onChange={photoGroup.setGroupId} />
        </>
      )}
      {ready ? null : (
        <Text level={LINE_LEVEL} tone="danger">
          {CHECK_IN_COPY.notFinished}
        </Text>
      )}
      {shown === undefined ? null : (
        <Text level={LINE_LEVEL} tone="danger" accessibilityLiveRegion="polite">
          {shown}
        </Text>
      )}
      <Button
        label={CHECK_IN_COPY.submit}
        onPress={submit}
        busy={send.isPending}
        disabled={!ready}
        fullWidth
      />
    </View>
  );
}

export function CheckInSheet(props: CheckInSheetProps) {
  const bounds = model.boundsOf(props.now, props.checkInDays);
  return (
    <Sheet visible={props.visible && bounds !== null} onClose={props.onClose}>
      {props.visible && bounds !== null ? <SheetBody {...props} bounds={bounds} /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexWrap: 'wrap' },
  grow: { flex: 1, textAlign: 'center' },
});
