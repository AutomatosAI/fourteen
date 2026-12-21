// What one workout or recipe offers under it (item.ts offersOf): save it, add it to the group's
// book or take it out, save a copy, delete it (after asking), report it (as an item of the book or of
// the library, whichever it was read from). Each change reads the book
// again; a refusal says why in a toast (refusals.ts). Deleting goes back to the list. With several
// groups (PRD-003 US-301) Share on the person's own item asks which group (the ones it is not in
// yet), and a line says where it is shared (ShareSheet.tsx ShareChoice).

import { useState } from 'react';
import { View } from 'react-native';

import { useOneAtATime } from '../lib/one-at-a-time';
import { ReportSheet } from '../reports/ReportSheet';
import { useTokens } from '../styles/theme';
import { Button, Sheet, Text, useToast } from '../ui';
import { contentOf, offersOf, type Found } from './item';
import { bookRefusalWords } from './refusals';
import { ShareChoice } from './ShareSheet';
import { ASK_COPY, ITEM_COPY } from './strings';
import { useItemChange, useKeep, type ItemChange } from './use-book';

const DONE_WORDS: Readonly<Record<ItemChange, string>> = Object.freeze({
  remove: ITEM_COPY.removed,
  share: ITEM_COPY.shared,
  unshare: ITEM_COPY.unshared,
  copy: ITEM_COPY.copied,
});

function RemoveAsk({ title, open, onClose, onRemove }: RemoveAskProps) {
  const { spacing } = useTokens();
  return (
    <Sheet visible={open} onClose={onClose}>
      <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
        <Text variant="title" level={3} accessibilityRole="header">
          {ITEM_COPY.removeTitle(title)}
        </Text>
        <Text level={4}>{ITEM_COPY.removeBody}</Text>
        <Button label={ITEM_COPY.removeConfirm} onPress={onRemove} fullWidth />
        <Button label={ITEM_COPY.removeCancel} variant="ghost" onPress={onClose} fullWidth />
      </View>
    </Sheet>
  );
}

type RemoveAskProps = {
  readonly title: string;
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onRemove: () => void;
};

export type ItemActionsProps = {
  readonly found: Found;
  readonly group: Readonly<{ owner: boolean }> | null;
  /** After a delete: the item is gone, so the screen goes back. */
  readonly onRemoved: () => void;
};

export function ItemActions({ found, group, onRemoved }: ItemActionsProps) {
  const { spacing } = useTokens();
  const toast = useToast();
  const once = useOneAtATime();
  const change = useItemChange();
  const keep = useKeep();
  const [asking, setAsking] = useState(false);
  const [reporting, setReporting] = useState(false);
  const offers = offersOf(found, group);
  const content = contentOf(found);
  const { id, by } = found.item;
  const run = (wanted: ItemChange, groupId?: string) =>
    once((settled) =>
      change.mutate(
        { change: wanted, id, groupId },
        {
          onSuccess: () => {
            toast.show(DONE_WORDS[wanted]);
            if (wanted === 'remove') onRemoved();
          },
          onError: (error) => toast.show(bookRefusalWords(error)),
          onSettled: settled,
        },
      ),
    );
  const save = () =>
    once((settled) =>
      keep.mutate(
        { content, by },
        {
          onSuccess: () => toast.show(ASK_COPY.saved(content.kind)),
          onError: (error) => toast.show(bookRefusalWords(error)),
          onSettled: settled,
        },
      ),
    );
  const busy = change.isPending || keep.isPending;
  return (
    <View style={{ gap: spacing.space2 }}>
      {offers.save ? (
        <Button label={ITEM_COPY.save} variant="outline" onPress={save} disabled={busy} fullWidth />
      ) : null}
      {offers.copy ? (
        <Button
          label={ITEM_COPY.saveCopy}
          variant="outline"
          onPress={() => run('copy')}
          disabled={busy}
          fullWidth
        />
      ) : null}
      <ShareChoice
        mine={found.kind === 'mine' ? found.item : null}
        offered={offers.share}
        busy={busy}
        onShare={(groupId) => run('share', groupId)}
      />
      {offers.unshare ? (
        <Button
          label={ITEM_COPY.unshare}
          variant="outline"
          onPress={() => run('unshare')}
          disabled={busy}
          fullWidth
        />
      ) : null}
      {offers.remove ? (
        <Button
          label={ITEM_COPY.remove}
          variant="ghost"
          onPress={() => setAsking(true)}
          disabled={busy}
          fullWidth
        />
      ) : null}
      {offers.report ? (
        <Button
          label={ITEM_COPY.report}
          variant="ghost"
          onPress={() => setReporting(true)}
          fullWidth
        />
      ) : null}
      <RemoveAsk
        title={content.title}
        open={asking}
        onClose={() => setAsking(false)}
        onRemove={() => {
          setAsking(false);
          run('remove');
        }}
      />
      <ReportSheet
        visible={reporting}
        target={{ kind: found.kind === 'library' ? 'library' : 'book', itemId: id }}
        onClose={() => setReporting(false)}
      />
    </View>
  );
}
