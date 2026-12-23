// The sheet round the picture of the week (PRD-004 US-407): the picture as it will be shared, square
// or tall, "Show the group's name" (on until turned off), and Share, which captures it and hands it
// to the system share sheet (src/group/share-picture.ts, as the invite picture does). It is drawn
// from what the phone holds from GET /v1/today and GET /v1/boards and sends nothing. The person's
// switches are read first and nothing is drawn before they are known; with nothing their group sees
// the sheet says so and opens What the group sees. While the boards cannot be read, their figures
// are left out and the sheet says which.

import { useRouter } from 'expo-router';
import EyeOff from 'lucide-react-native/icons/eye-off';
import Share2 from 'lucide-react-native/icons/share-2';
import { useRef, useState, type RefObject } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { useBoards } from '../boards/use-boards';
import { useSheetWidth } from '../layout/use-layout';
import { sharePicture } from '../group/share-picture';
import { useMyGroups } from '../group/use-on-screen';
import { routes } from '../navigation/routes';
import { useSharing } from '../sharing/use-sharing';
import { useTokens } from '../styles/theme';
import type { Week } from '../today/schemas';
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  SegmentedControl,
  Sheet,
  SwitchRow,
  Text,
  useToast,
} from '../ui';
import { nothingToShow, wrappedCardOf, type WrappedCard } from './card';
import { layoutOf, PICTURE_WIDTH, previewScale, type PictureShape } from './layout';
import { WRAPPED_COPY } from './strings';
import { WrappedPicture } from './WrappedPicture';

/** The most of the screen's height the preview takes, so Share is never far under it. */
const PREVIEW_PART = 0.5;
const SHAPES = [
  { value: 'square', label: WRAPPED_COPY.square },
  { value: 'tall', label: WRAPPED_COPY.tall },
] as const;

export type WrappedSheetProps = Readonly<{
  visible: boolean;
  week: Week;
  doingDry: boolean;
  finished: boolean;
  onClose: () => void;
}>;

type PreviewProps = Readonly<{
  card: WrappedCard;
  shape: PictureShape;
  picture: RefObject<View | null>;
}>;

/** The picture at its own size, shrunk to the sheet: the capture is of the whole one. */
function Preview({ card, shape, picture }: PreviewProps) {
  const { radii, spacing } = useTokens();
  const window = useWindowDimensions();
  // the sheet is a card from medium up, narrower than the window
  const sheetWidth = useSheetWidth();
  const scale = previewScale(shape, {
    width: sheetWidth - spacing.space9 * 2,
    height: window.height * PREVIEW_PART,
  });
  return (
    <View
      style={{
        alignSelf: 'center',
        width: PICTURE_WIDTH * scale,
        height: layoutOf(card, shape).height * scale,
        borderRadius: radii.card,
        overflow: 'hidden',
      }}
    >
      <View style={{ width: PICTURE_WIDTH, transformOrigin: 'top left', transform: [{ scale }] }}>
        <WrappedPicture ref={picture} card={card} shape={shape} />
      </View>
    </View>
  );
}

function Nothing({ onClose }: { readonly onClose: () => void }) {
  const router = useRouter();
  const open = () => {
    onClose();
    router.push(routes.sharing);
  };
  return (
    <EmptyState
      icon={EyeOff}
      title={WRAPPED_COPY.nothingTitle}
      message={WRAPPED_COPY.nothingMessage}
      action={{ label: WRAPPED_COPY.openSharing, onPress: open }}
    />
  );
}

type ReadyProps = Readonly<{
  card: WrappedCard;
  showGroup: boolean;
  onShowGroup: (on: boolean) => void;
  noBoards: boolean;
}>;

function Ready({ card, showGroup, onShowGroup, noBoards }: ReadyProps) {
  const toast = useToast();
  const picture = useRef<View>(null);
  const [shape, setShape] = useState<PictureShape>('square');
  const [sharing, setSharing] = useState(false);
  const share = async () => {
    setSharing(true);
    const shared = await sharePicture(picture, WRAPPED_COPY.dialogTitle);
    setSharing(false);
    if (!shared) toast.show(WRAPPED_COPY.failed);
  };
  return (
    <>
      <Text level={4} tone="muted">
        {WRAPPED_COPY.lead}
      </Text>
      <Preview card={card} shape={shape} picture={picture} />
      {noBoards ? (
        <Text level={4} tone="muted">
          {WRAPPED_COPY.noBoards}
        </Text>
      ) : null}
      <SegmentedControl
        options={SHAPES}
        value={shape}
        onChange={setShape}
        accessibilityLabel={WRAPPED_COPY.shape}
      />
      <SwitchRow title={WRAPPED_COPY.showGroup} value={showGroup} onChange={onShowGroup} />
      <Button
        label={WRAPPED_COPY.share}
        icon={Share2}
        onPress={() => void share()}
        busy={sharing}
        fullWidth
      />
    </>
  );
}

function Body({ week, doingDry, finished, onClose }: Omit<WrappedSheetProps, 'visible'>) {
  const sharing = useSharing();
  const boards = useBoards();
  const groupName = useMyGroups().onScreen?.name;
  const [showGroup, setShowGroup] = useState(true);
  if (sharing.data === undefined && sharing.isError) {
    return <ErrorState error={sharing.error} onRetry={() => void sharing.refetch()} />;
  }
  const boardsComing = boards.data === undefined && !boards.isError;
  if (sharing.data === undefined || boardsComing) {
    return <LoadingState label={WRAPPED_COPY.loading} />;
  }
  const card = wrappedCardOf({
    week,
    doingDry,
    boards: boards.data,
    sharing: sharing.data,
    finished,
    groupName,
    showGroup,
  });
  if (nothingToShow(card)) return <Nothing onClose={onClose} />;
  return (
    <Ready
      card={card}
      showGroup={showGroup}
      onShowGroup={setShowGroup}
      noBoards={boards.data === undefined}
    />
  );
}

export function WrappedSheet({ visible, ...props }: WrappedSheetProps) {
  const { spacing } = useTokens();
  return (
    <Sheet visible={visible} onClose={props.onClose}>
      {visible ? (
        <View style={{ gap: spacing.space4 }}>
          <Text variant="title" level={3} accessibilityRole="header">
            {props.finished ? WRAPPED_COPY.title : WRAPPED_COPY.soFarTitle}
          </Text>
          <Body {...props} />
          <Button label={WRAPPED_COPY.close} onPress={props.onClose} variant="ghost" fullWidth />
        </View>
      ) : null}
    </Sheet>
  );
}
