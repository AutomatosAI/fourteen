// The widgets' names and the links they open (US-308), shared by both phones. The names are the
// widget kinds: Android's provider names (app.json's react-native-android-widget entry) and the
// iPhone's WidgetKit kinds (targets/widget, written into Generated.swift); a test holds app.json
// to them. A tap opens the app's root (Today) or the pint sheet; neither link carries anything.

/** "Your week": the score, the sessions, who has trained today, the group's bars. */
export const WEEK_WIDGET = 'FourteenWeek';
/** "Pint button": one tap opens the pint sheet. */
export const PINT_WIDGET = 'FourteenPint';
export const WIDGET_NAMES = Object.freeze([WEEK_WIDGET, PINT_WIDGET] as const);
export type WidgetName = (typeof WIDGET_NAMES)[number];

/** The app's root: home, which is Today (src/navigation/outside-links.ts). */
export const WEEK_LINK = 'fourteen://';
/** The pint sheet on Today (src/navigation/outside-links.ts, the pint row). */
export const PINT_LINK = 'fourteen://pint';
