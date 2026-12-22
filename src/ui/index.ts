// The primitives every screen shares (PRD-001 §4.3, K5): features import from here and never write
// a second Button. One component per file; their logic is
// in variants.ts (pure, tested).

export { Button, type ButtonProps } from './Button';
export { Card, type CardHeader, type CardProps } from './Card';
export { Chip, type ChipProps } from './Chip';
export { CountBadge, type CountBadgeProps } from './CountBadge';
export { Divider, type DividerProps } from './Divider';
export { EmptyState, type EmptyStateProps } from './EmptyState';
export { ErrorState, type ErrorStateProps } from './ErrorState';
export { Foot, type FootProps } from './Foot';
export { FilterRow, type FilterRowProps } from './FilterRow';
export { Header, type HeaderAction, type HeaderActions, type HeaderProps } from './Header';
export { SCROLL_EVENT_THROTTLE_MS, type CollapsingTitle } from './header-model';
export { useCollapsingTitle, type CollapsingTitleHandlers } from './use-collapsing-title';
export { useAnnounce, type AnnounceOptions } from './use-announce';
export { TabBar, type TabBarProps } from './TabBar';
export {
  TABS_MOST,
  TAB_BAR_CHROME,
  type TabBarChrome,
  type TabBarShape,
  type TabSpec,
} from './tab-bar';
export { IconButton, type IconButtonProps } from './IconButton';
export { KeyPress, type KeyPressProps } from './KeyPress';
export { KeyboardLift, type KeyboardLiftProps } from './KeyboardLift';
export { ListRow, type ListRowProps } from './ListRow';
export { LoadingState, type LoadingStateProps } from './LoadingState';
export { OutOfDateNote, type OutOfDateNoteProps } from './OutOfDateNote';
export { SlidingKey, type SlidingKeyProps } from './SlidingKey';
export { Pill, type PillProps } from './Pill';
export { Screen, type ScreenProps } from './Screen';
export { Section, type SectionProps } from './Section';
export { SectionNote, type SectionNoteProps } from './SectionNote';
export { Sheet, type SheetProps } from './Sheet';
export {
  SegmentedControl,
  type SegmentOption,
  type SegmentedControlProps,
} from './SegmentedControl';
export { Slider, type SliderProps } from './Slider';
export { Switch, type SwitchProps } from './Switch';
export { SwitchRow, type SwitchRowProps } from './SwitchRow';
export { Text, type TextProps } from './Text';
export { TextField, type TextFieldProps } from './TextField';
export { Toast, type ToastProps } from './Toast';
export { ToastProvider, type ToastProviderProps, useToast, type ToastApi } from './ToastProvider';
export { UI_COPY } from './strings';
export { TOAST_DURATION_MS, toastPlacement, type ToastPlacement } from './overlay';
export {
  badgeText,
  countPhrase,
  errorCopy,
  pluralForm,
  type ButtonSize,
  type ButtonVariant,
  type IconButtonSize,
  type PluralForms,
  type TextLevel,
  type TextTone,
  type TextVariant,
  type Tone,
} from './variants';
