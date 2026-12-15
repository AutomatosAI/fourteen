// The sheets over the group chat for a message's actions (C-10 Group long-press, C-10 Group
// long-press AI; US-120): the menu a long press opens (Report, and Block {Name} on a friend's,
// with the line under them, actions.ts), then the report sheet (src/reports) or the block confirm
// (src/blocks). After a block the timeline is read again from its newest page (onBlocked). The
// person's own photo opens the delete confirm (src/photos/DeletePhotoSheet.tsx, US-209); the
// timeline is read again after it too.

import { View } from 'react-native';

import { BlockSheet } from '../blocks/BlockSheet';
import { BLOCK_COPY } from '../blocks/strings';
import { ReportSheet } from '../reports/ReportSheet';
import { DeletePhotoSheet } from '../photos/DeletePhotoSheet';
import { REPORT_COPY } from '../reports/strings';
import { useTokens } from '../styles/theme';
import { Button, Sheet, Text } from '../ui';
import { ACTION_BLOCK, ACTION_REPORT, sheetFor, type ActionSheet } from './actions';

const LINE_LEVEL = 4;
const NO_REPORT = Object.freeze({ kind: 'item', itemId: '' } as const);

export type MessageActionsProps = Readonly<{
  sheet: ActionSheet;
  onSheet: (sheet: ActionSheet) => void;
  /** A block or a photo's delete went through: the chat reads its newest page again. */
  onBlocked: () => void;
}>;

function Menu({ sheet, onSheet }: Omit<MessageActionsProps, 'onBlocked'>) {
  const { spacing } = useTokens();
  if (sheet.kind !== 'menu') return null;
  const { actions } = sheet;
  return (
    <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
      {actions.report === null ? null : (
        <Button
          label={actions.reportLabel}
          variant="outline"
          onPress={() => onSheet(sheetFor(actions, ACTION_REPORT))}
          fullWidth
        />
      )}
      {actions.block === null ? null : (
        <Button
          label={BLOCK_COPY.block(actions.block.name)}
          variant="outline"
          onPress={() => onSheet(sheetFor(actions, ACTION_BLOCK))}
          fullWidth
        />
      )}
      <Text level={LINE_LEVEL} tone="muted">
        {actions.line}
      </Text>
      <Button
        label={REPORT_COPY.cancel}
        variant="ghost"
        onPress={() => onSheet({ kind: 'none' })}
        fullWidth
      />
    </View>
  );
}

export function MessageActions({ sheet, onSheet, onBlocked }: MessageActionsProps) {
  const close = () => onSheet({ kind: 'none' });
  return (
    <>
      <Sheet visible={sheet.kind === 'menu'} onClose={close}>
        <Menu sheet={sheet} onSheet={onSheet} />
      </Sheet>
      <ReportSheet
        visible={sheet.kind === 'report'}
        target={sheet.kind === 'report' ? sheet.target : NO_REPORT}
        onClose={close}
      />
      <BlockSheet
        visible={sheet.kind === 'block'}
        memberId={sheet.kind === 'block' ? sheet.target.memberId : ''}
        name={sheet.kind === 'block' ? sheet.target.name : ''}
        onClose={close}
        onBlocked={onBlocked}
      />
      <DeletePhotoSheet
        visible={sheet.kind === 'deletePhoto'}
        photoId={sheet.kind === 'deletePhoto' ? sheet.target.photoId : ''}
        onClose={close}
        onDeleted={onBlocked}
      />
    </>
  );
}
