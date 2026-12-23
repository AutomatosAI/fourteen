// How to do a move (PRD-004 US-414): its picture with the credit under it, then its steps with
// theirs, whichever there are. The player draws it last on a move's screen, so nothing above it ever
// moves; a workout's page draws it under the move once the person opens it. The steps come from an
// open exercise database, not from a coach, so they carry their credit and no AI caption. Drawn
// again only when the move changes: the player redraws with every tick of its clock.

import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Text } from '../ui';
import { MoveCredit } from './MoveCredit';
import { MoveImage } from './MoveImage';
import { usePictureRoom } from './picture-room';
import type { MoveHelp, MoveSteps } from './schemas';
import { pictureBox, type Shape } from './size';
import { MOVES_COPY } from './strings';

const STEP_LEVEL = 1;
const NUMBER = 28;

function Steps({ steps }: Readonly<{ steps: MoveSteps }>) {
  const { relief, spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space3 }}>
      <Text variant="eyebrow" tone="muted" accessibilityRole="header">
        {MOVES_COPY.howTo}
      </Text>
      {steps.lines.map((line, index) => (
        <View
          key={`step-${index}`}
          style={[styles.row, { gap: spacing.space3 }]}
          accessible
          accessibilityLabel={
            steps.lines.length > 1 ? `${MOVES_COPY.step(index + 1)} ${line}` : undefined
          }
        >
          {steps.lines.length > 1 ? (
            <View style={[styles.number, { borderColor: relief.edge }]}>
              <Text level={3} weight={700} fit>
                {String(index + 1)}
              </Text>
            </View>
          ) : null}
          <Text level={STEP_LEVEL} style={styles.words}>
            {line}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Across a room the picture stands in the middle, its credit under its own left edge. */
function standing(shape: Shape, room: number | null) {
  if (room === null) return null;
  const { maxWidth } = pictureBox(shape, room);
  return { width: '100%', maxWidth, alignSelf: 'center' } as const;
}

export const MoveHelpView = memo(function MoveHelpView({ help }: { readonly help: MoveHelp }) {
  const { spacing } = useTokens();
  const { picture, steps, source } = help;
  const room = usePictureRoom();
  return (
    <View style={{ gap: spacing.space3 }}>
      {picture === null ? null : (
        <View style={standing(picture, room)}>
          <MoveImage key={picture.id} move={help.name} picture={picture} tallest={room} />
          <MoveCredit kind="picture" credit={picture.credit} source={source} />
        </View>
      )}
      {steps === null ? null : (
        <View>
          <Steps steps={steps} />
          <MoveCredit kind="steps" credit={steps.credit} source={source} />
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  number: {
    width: NUMBER,
    height: NUMBER,
    borderRadius: NUMBER / 2,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // the line's first words sit beside the middle of its number
  words: { flex: 1, paddingTop: 2 },
});
