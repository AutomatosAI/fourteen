// The words on the picture of the week. Everywhere else in the app words grow with the person's
// text size; on the picture they must come out the same size whoever made it, since it is sent to
// other people and its parts are laid out to the point (layout.ts). So scaling stays on, as it is
// for every Text, and the size asked for is divided by the phone's own scale: the two cancel. What
// the picture shows is in its label too, which VoiceOver and TalkBack read whole.

import { useWindowDimensions, type TextStyle } from 'react-native';

import type { FontWeight } from '../styles/fonts';
import { Text, type TextTone } from '../ui';
import { PICTURE_TYPE, type PictureType } from './layout';

export type PictureTextProps = Readonly<{
  type: PictureType;
  children: string;
  tone?: TextTone;
  weight?: FontWeight;
  align?: TextStyle['textAlign'];
  /** May be given less room than it needs (a group's name): on one line it shrinks, then is cut short. */
  shrinks?: boolean;
  /** The lines it may take before it is cut short: one, unless named. */
  lines?: number;
}>;

/** The sizes drawn in the headings' face; the rest are the reading face. */
const HEADINGS: ReadonlySet<PictureType> = new Set(['title', 'titleTall', 'figure']);

export function PictureText(props: PictureTextProps) {
  const { type, children, tone, weight, align, shrinks = false, lines = 1 } = props;
  const { fontScale } = useWindowDimensions();
  const { size, line } = PICTURE_TYPE[type];
  const heading = HEADINGS.has(type);
  return (
    <Text
      variant={heading ? 'title' : 'body'}
      level={heading ? 1 : 3}
      tone={tone}
      weight={weight}
      fit={shrinks && lines === 1}
      numberOfLines={lines}
      style={{
        fontSize: size / fontScale,
        lineHeight: line / fontScale,
        textAlign: align,
        flexShrink: shrinks ? 1 : 0,
      }}
    >
      {children}
    </Text>
  );
}
