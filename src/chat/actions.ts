// What a long press on a chat row offers (C-10 Group long-press, C-10 Group long-press AI; US-120):
// on a friend's message "Report" and "Block {Name}" with "Reports go to us, not to the group.
// Blocking hides {Name}'s messages from you; they aren't told."; on a coach's message "Report this"
// with "Reports go to us, not to the group."; nothing on the person's own messages, an event line,
// a removed or held-back message, or a coach's reply still streaming (the timeline does not hold
// it yet, so there is nothing to name). The same actions are the row's accessibility actions, so
// they are reachable without a long press. A friend with no memberId (a writer the server cannot
// name) can be reported, not blocked. Pure.

import { BLOCK_COPY } from '../blocks/strings';
import type { ReportTarget } from '../reports/schemas';
import { REPORT_COPY } from '../reports/strings';
import { CHAT_COPY } from './strings';
import type { ChatRow } from './view';

export type BlockTarget = Readonly<{ memberId: string; name: string }>;

export type MessageActions = Readonly<{
  report: ReportTarget;
  /** The report action's words: "Report" on a friend's, "Report this" on a coach's. */
  reportLabel: string;
  block: BlockTarget | null;
  /** The line under the actions. */
  line: string;
}>;

/** The actions a row offers; null for a row with none. */
export function messageActions(row: ChatRow): MessageActions | null {
  if (row.kind === 'coach') {
    if (row.itemId === null) return null;
    return {
      report: { kind: 'item', itemId: row.itemId },
      reportLabel: REPORT_COPY.title,
      block: null,
      line: REPORT_COPY.goesTo,
    };
  }
  if (row.kind !== 'friend') return null;
  const name = row.name ?? CHAT_COPY.someone;
  const block = row.memberId === null ? null : { memberId: row.memberId, name };
  return {
    report: { kind: 'item', itemId: row.itemId },
    reportLabel: CHAT_COPY.report,
    block,
    line:
      block === null
        ? REPORT_COPY.goesTo
        : `${REPORT_COPY.goesTo} ${BLOCK_COPY.confirmBody(block.name)}`,
  };
}

/** A row's accessibility action names. */
export const ACTION_REPORT = 'report';
export const ACTION_BLOCK = 'block';

export type RowAction = Readonly<{ name: string; label: string }>;

/** The row's accessibility actions: the same as its long press. */
export function rowActionsOf(actions: MessageActions): readonly RowAction[] {
  const report = { name: ACTION_REPORT, label: actions.reportLabel };
  return actions.block === null
    ? [report]
    : [report, { name: ACTION_BLOCK, label: BLOCK_COPY.block(actions.block.name) }];
}

/** Which sheet is open over the chat for a row's actions. */
export type ActionSheet =
  | Readonly<{ kind: 'none' }>
  | Readonly<{ kind: 'menu'; actions: MessageActions }>
  | Readonly<{ kind: 'report'; target: ReportTarget }>
  | Readonly<{ kind: 'block'; target: BlockTarget }>;

export const NO_SHEET: ActionSheet = Object.freeze({ kind: 'none' });

/** The sheet an accessibility action (or a pick in the menu) opens; none for an unknown name. */
export function sheetFor(actions: MessageActions, name: string): ActionSheet {
  if (name === ACTION_REPORT) return { kind: 'report', target: actions.report };
  if (name === ACTION_BLOCK && actions.block !== null) {
    return { kind: 'block', target: actions.block };
  }
  return NO_SHEET;
}
