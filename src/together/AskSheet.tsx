// The one sheet of Train together, on a workout's page and in the room: the lines of the wording
// 2027-06 first, then whether to put away the workout under way, then whatever else the screen asks
// (which group). One sheet, never two: iOS does not open a second while the first is still closing, and
// agreeing is followed at once by the question.

import type { ReactNode } from 'react';
import { View } from 'react-native';

import { MoreFirstLines, type MoreFirst } from '../consent/MoreFirst';
import { useTokens } from '../styles/theme';
import { Button, Sheet, Text } from '../ui';
import { startAsk, type Player } from '../workouts/player';
import { START_COPY } from '../workouts/strings';
import { TOGETHER_WORDING_COPY } from './strings';

/** What Start would ask of the workout under way. */
function replaceWords(player: Player | null): string {
  const under = startAsk(player);
  if (under === null) return '';
  return under.finished ? START_COPY.finished(under.title) : START_COPY.running(under.title);
}

type ReplaceProps = Readonly<{ words: string; onStart: () => void; onClose: () => void }>;

function ReplaceQuestion({ words, onStart, onClose }: ReplaceProps) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {START_COPY.title}
      </Text>
      <Text level={4}>{words}</Text>
      <Button label={START_COPY.start} onPress={onStart} fullWidth />
      <Button label={START_COPY.carryOn} variant="ghost" onPress={onClose} fullWidth />
    </View>
  );
}

export type AskSheetProps = Readonly<{
  more: MoreFirst;
  /** The workout under way, while the person is asked whether to put it away; else null. */
  replacing: Player | null;
  onReplace: () => void;
  onClose: () => void;
  /** What the screen asks besides, or nothing. */
  children?: ReactNode;
}>;

export function AskSheet({ more, replacing, onReplace, onClose, children = null }: AskSheetProps) {
  const visible = more.waiting !== null || replacing !== null || children !== null;
  const close = () => {
    more.close();
    onClose();
  };
  return (
    <Sheet visible={visible} onClose={close}>
      {more.waiting !== null ? (
        <MoreFirstLines more={more} words={TOGETHER_WORDING_COPY} />
      ) : replacing !== null ? (
        <ReplaceQuestion words={replaceWords(replacing)} onStart={onReplace} onClose={onClose} />
      ) : (
        children
      )}
    </Sheet>
  );
}
