// The room across a recipe's page for its picture or the plate: the full width, and as tall as the
// picture's shape makes it, before the picture is there. What is drawn in it fills it on both sides, so
// an image never takes its size from its own pixels.

import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTokens } from '../../styles/theme';

type PictureFrameProps = Readonly<{ shape: number; children: ReactNode }>;

export function PictureFrame({ shape, children }: PictureFrameProps) {
  const { radii } = useTokens();
  return (
    <View style={[styles.frame, { aspectRatio: shape, borderRadius: radii.card }]}>{children}</View>
  );
}

const styles = StyleSheet.create({ frame: { width: '100%', overflow: 'hidden' } });
