// The text field: a well (PRD-008), its line the edge colour, the accent's while in use, the warning
// ink's with a mark and the error's words when they are wrong; off, it lies flat with a dashed line.
// The well is the frame's, round one line and card-cornered round a multiline area. It always
// has a label: shown above the field, or only to VoiceOver when hidden (the composer's 'Message
// Auto'). The error, else the helper, is the accessibility hint. A5: the dress gives the field's
// radius (the style's input: Play's 12, HUD's 0) and the label's face, case and tracking (Play's
// and HUD's small label in capitals); the keyboard takes Play's and HUD's tone
// (keyboardAppearanceFor), a caller's keyboardAppearance first. Its heights are the style's
// (useStyle().controls.field, rule 3.5). A single-line field is drawn 40 tall and takes the 44 pt
// touch the other controls take (rules 3.2, 10.1; variants.ts fieldTouch): the input sits in a
// frame whose slop grows it to 44, and a tap in that slop focuses the input, unless the field
// cannot be edited (disabled, readOnly or editable={false}: text-field-model.ts). The slop is on the
// frame, not the input, because Android's text input does not read hitSlop (React Native reads it
// only on a view); the field's own box makes room for it, so nothing is drawn or laid out anew.

import CircleAlert from 'lucide-react-native/icons/circle-alert';
import { useRef, useState } from 'react';
import {
  StyleSheet,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type TargetedEvent,
  type TextInputProps,
} from 'react-native';

import { useDress } from '../styles/dress/use-dress';
import { keyboardAppearanceFor } from '../styles/ground/ground';
import type { FieldMetrics } from '../styles/controls';
import { useStyle } from '../styles/theme';
import type { Tokens } from '../styles/tokens';
import { Text } from './Text';
import { fieldLabelStyle } from './dressed';
import { ICON_STROKE } from './paint';
import { fieldEditable } from './text-field-model';
import {
  FIELD_LINE_MOST,
  fieldNote,
  fieldPaint,
  fieldTouch,
  textFace,
  type FieldPaint,
} from './variants';
import { selectionProps } from './selection';

const NOTE_LEVEL = 3;
const NOTE_ICON = 16;

type FocusEvent = NativeSyntheticEvent<TargetedEvent>;

export type TextFieldProps = Omit<
  TextInputProps,
  'style' | 'placeholderTextColor' | 'accessibilityLabel' | 'multiline'
> & {
  readonly label: string;
  readonly hideLabel?: boolean;
  readonly multiline?: boolean;
  readonly helper?: string;
  /** The words under an invalid field; its presence marks the field invalid. */
  readonly error?: string;
  readonly disabled?: boolean;
};

/** The words' own face and room: the well itself is the frame's (wellStyle). */
function inputStyle(tokens: Tokens, tone: FieldPaint, multiline: boolean) {
  const face = textFace(tokens.type, 'body1');
  // the line is 1 pt or 2: the words keep their place whichever it is
  const spare = FIELD_LINE_MOST - tone.borderWidth;
  return {
    fontFamily: face.fontFamily,
    fontSize: face.fontSize,
    // a single-line iOS field drifts off centre with a lineHeight; a multiline area needs one
    lineHeight: multiline ? face.lineHeight : undefined,
    color: tone.color,
    paddingHorizontal: tokens.spacing.space5 + spare,
    paddingVertical: tokens.spacing.space3 + spare,
  };
}

/** The words' least height: the field's, less the well's own line above and below. */
function wordsHeight(field: FieldMetrics, tone: FieldPaint, multiline: boolean): number {
  return (multiline ? field.multilineMinHeight : field.height) - tone.borderWidth * 2;
}

function wellStyle(tone: FieldPaint, radius: number) {
  return {
    backgroundColor: tone.backgroundColor,
    borderColor: tone.borderColor,
    borderStyle: tone.borderStyle,
    borderWidth: tone.borderWidth,
    borderRadius: radius,
    boxShadow: tone.boxShadow,
  };
}

/** What is wrong, with its own mark, or the helper. */
function Note({ note }: { readonly note: NonNullable<ReturnType<typeof fieldNote>> }) {
  const { colours, spacing } = useStyle().tokens;
  return (
    <View style={[styles.note, { gap: spacing.space2 }]}>
      {note.tone === 'warning' ? (
        <CircleAlert size={NOTE_ICON} color={colours.warnInk} strokeWidth={ICON_STROKE} />
      ) : null}
      <Text level={NOTE_LEVEL} tone={note.tone} style={styles.noteWords}>
        {note.text}
      </Text>
    </View>
  );
}

export function TextField({
  label,
  hideLabel = false,
  multiline = false,
  helper,
  error,
  disabled = false,
  readOnly,
  editable,
  onFocus,
  onBlur,
  ...input
}: TextFieldProps) {
  const style = useStyle();
  const dress = useDress();
  const { tokens } = style;
  const { field } = style.controls;
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<TextInput>(null);
  const touch = fieldTouch(field, multiline);
  const canEdit = fieldEditable({ disabled, readOnly, editable });
  const tone = fieldPaint(tokens, { focused, invalid: error !== undefined, disabled });
  const note = fieldNote(error, helper);
  const handleFocus = (event: FocusEvent) => {
    setFocused(true);
    onFocus?.(event);
  };
  const handleBlur = (event: FocusEvent) => {
    setFocused(false);
    onBlur?.(event);
  };
  // a touch in the frame's slop, just outside the drawn field, focuses it as a touch on it does
  const takesTouch = () => canEdit;
  const focus = () => inputRef.current?.focus();
  return (
    <View style={[styles.field, touch.room, { gap: tokens.spacing.space2 }]}>
      {hideLabel ? null : (
        // the field itself carries the label, so VoiceOver does not read it twice
        <Text style={fieldLabelStyle(style)} accessible={false} importantForAccessibility="no">
          {label}
        </Text>
      )}
      <View
        collapsable={false}
        hitSlop={touch.slop}
        onStartShouldSetResponder={takesTouch}
        onResponderRelease={focus}
        style={wellStyle(tone, multiline ? tokens.radii.card : dress.radii.input)}
      >
        <TextInput
          {...input}
          ref={inputRef}
          multiline={multiline}
          editable={canEdit}
          onFocus={handleFocus}
          onBlur={handleBlur}
          allowFontScaling
          keyboardAppearance={input.keyboardAppearance ?? keyboardAppearanceFor(style)}
          accessibilityLabel={label}
          accessibilityHint={note?.text}
          accessibilityState={{ disabled }}
          placeholderTextColor={tone.placeholder}
          {...selectionProps(tokens.colours)}
          style={[
            inputStyle(tokens, tone, multiline),
            multiline ? styles.multiline : null,
            { minHeight: wordsHeight(field, tone, multiline) },
          ]}
        />
      </View>
      {note ? <Note note={note} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { alignSelf: 'stretch' },
  note: { flexDirection: 'row', alignItems: 'center' },
  noteWords: { flexShrink: 1 },
  multiline: { textAlignVertical: 'top' },
});
