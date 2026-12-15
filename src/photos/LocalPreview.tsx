// A picked photo's preview (US-209): the redrawn file on the phone (prepare.ts), never the photo as
// it was picked, drawn at a width with its shape kept and its height capped.

import { Image } from 'react-native';

import { useTokens } from '../styles/theme';
import { heightAt, type Size } from './size';

export type LocalPreviewProps = Readonly<{
  uri: string;
  label: string;
  width: number;
  maxHeight: number;
  /** Its shape; square when not known (a pending post's row). */
  size?: Size;
}>;

const SQUARE: Size = Object.freeze({ width: 1, height: 1 });

export function LocalPreview({ uri, label, width, maxHeight, size = SQUARE }: LocalPreviewProps) {
  const { colours, radii } = useTokens();
  const height = Math.min(heightAt(width, size), maxHeight);
  return (
    <Image
      source={{ uri }}
      style={{ width, height, borderRadius: radii.card, backgroundColor: colours.muted }}
      resizeMode="cover"
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
    />
  );
}
