// The two widgets drawn on Android (US-308), light and dark, from the note (store.ts) and the
// rules build.ts holds: "Your week" (small: the score and who has trained; wider: the sessions,
// the crown and the group's two bars too) and "Pint button". The words grow with the phone's font
// size and are cut with an ellipsis rather than spill; a whole widget is one tap with one label
// TalkBack reads. Only .android files import react-native-android-widget: its module is missing on
// an iPhone and throws when asked for.

import { FlexWidget, TextWidget, type WidgetInfo } from 'react-native-android-widget';

import { DEFAULT_LOOK } from '../styles/tokens/looks';
import type { ColourScheme, LookId } from '../styles/tokens/types';
import { weekWidgetView, type WeekWidgetView, type WidgetBar } from './build';
import { PINT_LINK, PINT_WIDGET, WEEK_LINK } from './names';
import type { WidgetNote } from './note';
import { widgetPaint, type WidgetPaint } from './paint';
import { WIDGET_COPY } from './strings';

/** Narrower than this (dp) is the small widget. */
const WIDE_FROM = 250;
const PAD = 14;
const GAP = 4;
const RADIUS = 22;
const BAR_HEIGHT = 6;
const TYPE = Object.freeze({ big: 28, line: 14, small: 12 });

type Drawn = Readonly<{ light: React.JSX.Element; dark: React.JSX.Element }>;
type Week = Extract<WeekWidgetView, { kind: 'week' }>;

function Line({
  text,
  paint,
  size,
  strong,
}: {
  text: string;
  paint: string;
  size: number;
  strong?: boolean;
}) {
  return (
    <TextWidget
      text={text}
      maxLines={1}
      truncate="END"
      style={{ color: paint as `#${string}`, fontSize: size, fontWeight: strong ? '700' : '400' }}
    />
  );
}

function Frame({
  paint,
  link,
  label,
  children,
}: {
  paint: WidgetPaint;
  link: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: link }}
      accessibilityLabel={label}
      style={{
        height: 'match_parent',
        width: 'match_parent',
        padding: PAD,
        borderRadius: RADIUS,
        backgroundColor: paint.ground,
        flexDirection: 'column',
        justifyContent: 'space-between',
        flexGap: GAP,
      }}
    >
      {children}
    </FlexWidget>
  );
}

function Bar({
  bar,
  paint,
  lit,
  width,
}: {
  bar: WidgetBar;
  paint: WidgetPaint;
  lit: string;
  width: number;
}) {
  const share = bar.target === 0 ? 0 : Math.min(bar.done / bar.target, 1);
  const done = Math.round(share * width);
  return (
    <FlexWidget style={{ flexDirection: 'column', flexGap: 2 }}>
      <Line text={`${bar.label}  ${bar.value}`} paint={paint.muted} size={TYPE.small} />
      <FlexWidget
        style={{
          flexDirection: 'row',
          width,
          height: BAR_HEIGHT,
          borderRadius: BAR_HEIGHT,
          backgroundColor: paint.track,
        }}
      >
        <FlexWidget
          style={{
            width: done,
            height: BAR_HEIGHT,
            borderRadius: BAR_HEIGHT,
            backgroundColor: lit as `#${string}`,
          }}
        />
      </FlexWidget>
    </FlexWidget>
  );
}

type LinesProps = { view: Week; paint: WidgetPaint; width: number };

/** What the wider widget adds: the sessions, the crown and the group's two bars. */
function WideLines({ view, paint, width }: LinesProps) {
  const barWidth = Math.max(width - PAD * 2, 0);
  const [sessions, dryDays] = view.bars;
  const line = (text: string | null) =>
    text === null ? null : <Line text={text} paint={paint.text} size={TYPE.line} />;
  return (
    <FlexWidget style={{ flexDirection: 'column', flexGap: GAP, width: 'match_parent' }}>
      {line(view.sessions)}
      {line(view.crown)}
      {sessions ? <Bar bar={sessions} paint={paint} lit={paint.session} width={barWidth} /> : null}
      {dryDays ? <Bar bar={dryDays} paint={paint} lit={paint.dry} width={barWidth} /> : null}
    </FlexWidget>
  );
}

function WeekLines({ view, paint, width, wide }: LinesProps & { wide: boolean }) {
  return (
    <FlexWidget style={{ flexDirection: 'column', flexGap: GAP, width: 'match_parent' }}>
      <Line text={view.group} paint={paint.muted} size={TYPE.small} strong />
      <Line
        text={view.score ?? WIDGET_COPY.noWeek}
        paint={paint.text}
        size={view.score ? TYPE.big : TYPE.line}
        strong
      />
      <Line text={view.trained} paint={paint.text} size={TYPE.line} />
      {wide ? <WideLines view={view} paint={paint} width={width} /> : null}
      <Line text={view.asOf} paint={paint.muted} size={TYPE.small} />
    </FlexWidget>
  );
}

function weekIn(view: WeekWidgetView, paint: WidgetPaint, info: WidgetInfo) {
  if (view.kind === 'open') {
    return (
      <Frame paint={paint} link={WEEK_LINK} label={view.a11y}>
        <Line text={WIDGET_COPY.weekName} paint={paint.muted} size={TYPE.small} strong />
        <Line text={view.line} paint={paint.text} size={TYPE.line} strong />
      </Frame>
    );
  }
  return (
    <Frame paint={paint} link={WEEK_LINK} label={view.a11y}>
      <WeekLines view={view} paint={paint} wide={info.width >= WIDE_FROM} width={info.width} />
    </Frame>
  );
}

function pintIn(paint: WidgetPaint) {
  return (
    <Frame paint={paint} link={PINT_LINK} label={WIDGET_COPY.pintA11y}>
      <Line text={WIDGET_COPY.pintName} paint={paint.muted} size={TYPE.small} strong />
      <TextWidget
        text={WIDGET_COPY.pintLabel}
        maxLines={3}
        truncate="END"
        style={{ color: paint.text, fontSize: TYPE.line, fontWeight: '700' }}
      />
    </Frame>
  );
}

function drawOne(
  name: string,
  info: WidgetInfo,
  note: WidgetNote | null,
  scheme: ColourScheme,
  now: Date,
) {
  const look: LookId = note?.look ?? DEFAULT_LOOK;
  const paint = widgetPaint(look, scheme);
  return name === PINT_WIDGET ? pintIn(paint) : weekIn(weekWidgetView(note, now), paint, info);
}

/** A widget, light and dark: the phone picks by its own setting. */
export function drawWidget(
  info: WidgetInfo,
  note: WidgetNote | null,
  now: Date = new Date(),
): Drawn {
  return {
    light: drawOne(info.widgetName, info, note, 'light', now),
    dark: drawOne(info.widgetName, info, note, 'dark', now),
  };
}
