// "Mention someone" (C-10 Group mention): opened by typing `@` in the message box, it lists the
// three coaches first with what each is for ("Coach · AI"), then the other members, narrowed by
// what has been typed after the `@`. A pick writes "@Name " in the text and keeps the mention as
// data (mentions.ts). Nothing shows when nothing matches.

import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { ListRow, Text } from '../ui';
import type { MentionOption } from './mentions';
import { CHAT_COPY } from './strings';

const LIST_MOST = 6;

export type MentionListProps = {
  readonly options: readonly MentionOption[];
  readonly onPick: (option: MentionOption) => void;
};

const noteOf = (option: MentionOption) =>
  option.target.type === 'coach' ? CHAT_COPY.mentionNote[option.target.coach] : undefined;

export function MentionList({ options, onPick }: MentionListProps) {
  const { spacing } = useTokens();
  if (options.length === 0) return null;
  return (
    <View style={{ gap: spacing.space1 }}>
      <Text variant="eyebrow" tone="muted" accessibilityRole="header">
        {CHAT_COPY.mentionTitle}
      </Text>
      {options.slice(0, LIST_MOST).map((option) => (
        <ListRow
          key={option.target.type === 'coach' ? option.target.coach : option.target.memberId}
          title={option.label}
          summary={noteOf(option)}
          onPress={() => onPick(option)}
        />
      ))}
    </View>
  );
}
