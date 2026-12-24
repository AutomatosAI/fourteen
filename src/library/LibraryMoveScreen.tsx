// One move of the library (PRD-006; /coaches/moves/{id}), on Coaches's stack: its name, the muscles
// it works and its kit, then its picture and its steps with the credit of each, as a workout's move
// shows them (src/moves/MoveHelpView.tsx). A move with no steps still credits its words under its
// name. While it loads the screen says so; a move the library no longer has says that; any other
// failure has Try again. It is drawn as the page of its place (LibraryRoutes.tsx), beside the list
// on a wide window, where it needs no header.

import { View } from 'react-native';

import { ApiError } from '../api/errors';
import { MoveCredit } from '../moves/MoveCredit';
import { MoveHelpView } from '../moves/MoveHelpView';
import { usePaneHeader } from '../layout/pane';
import { routes } from '../navigation/routes';
import { useTokens } from '../styles/theme';
import { EmptyState, ErrorState, Header, LoadingState, Text } from '../ui';
import type { LibraryMove } from './schemas';
import { LIBRARY_COPY } from './strings';
import { useLibraryMove } from './use-library';

const LINE_LEVEL = 4;

function Fact({ label, values }: Readonly<{ label: string; values: readonly string[] }>) {
  if (values.length === 0) return null;
  return (
    <Text level={LINE_LEVEL}>
      <Text level={LINE_LEVEL} tone="muted">
        {`${label}: `}
      </Text>
      {values.join(', ')}
    </Text>
  );
}

function Body({ move }: { readonly move: LibraryMove }) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
      <View>
        <Text variant="title" level={2} accessibilityRole="header">
          {move.name}
        </Text>
        {move.help.steps === null ? (
          <MoveCredit kind="words" credit={move.words} source={move.source} />
        ) : null}
      </View>
      <View style={{ gap: spacing.space1 }}>
        <Fact label={LIBRARY_COPY.works} values={move.muscles} />
        <Fact label={LIBRARY_COPY.also} values={move.also} />
        <Fact
          label={LIBRARY_COPY.needs}
          values={move.kit.length === 0 ? [LIBRARY_COPY.noKit] : move.kit}
        />
      </View>
      <MoveHelpView help={move.help} />
    </View>
  );
}

const isGone = (error: unknown): boolean => error instanceof ApiError && error.kind === 'not_found';

function Gone() {
  return <EmptyState title={LIBRARY_COPY.moveGone} message={LIBRARY_COPY.moveGoneHint} />;
}

function Found({ id }: { readonly id: number }) {
  const move = useLibraryMove(id);
  if (move.data !== undefined) return <Body move={move.data} />;
  if (move.isError) {
    return isGone(move.error) ? (
      <Gone />
    ) : (
      <ErrorState error={move.error} onRetry={() => void move.refetch()} />
    );
  }
  return <LoadingState label={LIBRARY_COPY.moveLoading} inline />;
}

export function MovePane({ id }: { readonly id: number | null }) {
  const header = usePaneHeader(routes.moves);
  return (
    <>
      {header === null ? null : <Header title={LIBRARY_COPY.title} {...header} />}
      {id === null ? <Gone /> : <Found id={id} />}
    </>
  );
}
