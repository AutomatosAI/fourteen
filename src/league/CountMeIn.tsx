// "Count me in" (PRD-004 US-408), for the group on screen: the card shown once in each league, with
// Count me in and Not me, and the switch behind it, in What the group sees and in the League view. A
// person is off until they choose. Each says what the other groups see ("Every group in the league
// sees this": the team's average, never a name or a figure of theirs). Turning it on asks for the
// wording "2027-05" first when they have not agreed to it, then carries on; turning it off asks
// nothing. Nothing is drawn by a server before leagues, or with no league to count in.

import { View } from 'react-native';

import { WordingSheet } from '../dinners/WordingSheet';
import { useWhoSees } from '../sharing/use-who-sees';
import { useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import { Button, Card, SwitchRow, Text } from '../ui';
import { countNote, type CountNote } from './ask';
import { COUNT_COPY } from './strings';
import { useCountAsk, useCountChoice, useCountSwitch } from './use-count';

const NOTES: Readonly<Record<NonNullable<CountNote>, string>> = Object.freeze({
  steppedBack: COUNT_COPY.steppedBack,
  notSharing: COUNT_COPY.notSharing,
});

/** The card each member sees once; nothing once answered, counted or over. */
export function CountAskCard() {
  const { spacing } = useTokens();
  const label = useWhoSees();
  const ask = useCountAsk();
  const choice = useCountChoice(ask.answered);
  if (ask.league === null) return null;
  return (
    <Card>
      <View style={{ gap: spacing.space3 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {COUNT_COPY.askTitle(ask.league.name)}
        </Text>
        <Text level={4}>{COUNT_COPY.askBody}</Text>
        <WhoSees seen={label('league.teams')} what={COUNT_COPY.average} />
        <Button label={COUNT_COPY.countMeIn} onPress={choice.turnOn} busy={choice.busy} fullWidth />
        <Button
          label={COUNT_COPY.notMe}
          variant="outline"
          onPress={ask.answered}
          disabled={choice.busy}
          fullWidth
        />
      </View>
      <WordingSheet {...choice.wording} />
    </Card>
  );
}

/** The switch, wherever it is drawn: on or off as the server holds it. */
export function CountSwitchCard() {
  const { spacing } = useTokens();
  const label = useWhoSees();
  const state = useCountSwitch();
  const choice = useCountChoice();
  if (state === null) return null;
  const note = countNote(state.sharing);
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        {state.groupName === null ? null : (
          <Text level={4}>{COUNT_COPY.forGroup(state.groupName)}</Text>
        )}
        <SwitchRow
          title={COUNT_COPY.title}
          detail={COUNT_COPY.detail}
          note={note === null ? null : NOTES[note]}
          value={state.on}
          disabled={choice.busy}
          onChange={(next) => (next ? choice.turnOn() : choice.turnOff())}
        />
        <WhoSees seen={label('league.teams')} what={COUNT_COPY.average} />
      </View>
      <WordingSheet {...choice.wording} />
    </Card>
  );
}
