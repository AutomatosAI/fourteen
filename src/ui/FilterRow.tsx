// One filter of a list: its name over a row of pills that scrolls sideways, the words for no filter
// first and picked until another is. Picking the one that is picked goes back to no filter. With
// nothing to pick, nothing is drawn. (A question with one answer always picked is a form's Choice,
// src/book/AskForm.tsx.)

import { ScrollView, StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Pill } from './Pill';
import { Text } from './Text';

export type FilterRowProps<T extends string> = Readonly<{
  title: string;
  /** The first pill: no filter. */
  any: string;
  options: readonly T[];
  words: (option: T) => string;
  value: T | null;
  onChange: (value: T | null) => void;
}>;

export function FilterRow<T extends string>(props: FilterRowProps<T>) {
  const { title, any, options, words, value, onChange } = props;
  const { spacing } = useTokens();
  if (options.length === 0) return null;
  return (
    <View style={{ gap: spacing.space2 }}>
      <Text variant="eyebrow" accessibilityRole="header">
        {title}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={[styles.row, { gap: spacing.space2 }]}>
          <Pill label={any} selected={value === null} onPress={() => onChange(null)} />
          {options.map((option) => (
            <Pill
              key={option}
              label={words(option)}
              selected={option === value}
              onPress={() => onChange(option === value ? null : option)}
            />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
});
