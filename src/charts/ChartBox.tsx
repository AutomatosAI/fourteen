// The box a chart draws in: it measures its own width, then draws its child at that width and the
// height given. Nothing is drawn before the first measure, so no chart is ever drawn at a guessed
// size. Drawing only: what it means is the chart's own label.

import { useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';

export function ChartBox({
  height,
  children,
}: {
  readonly height: number;
  readonly children: (width: number) => ReactNode;
}) {
  const [width, setWidth] = useState(0);
  const measure = (event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.width);
    if (next !== width) setWidth(next);
  };
  return (
    <View onLayout={measure} style={{ height, width: '100%' }}>
      {width > 0 ? children(width) : null}
    </View>
  );
}
