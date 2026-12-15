// What Join shows for a code once it is looked up: checking; the group's name, who is in (their
// initials and names, owner first), who started it, the forfeit, the next season's dates and its
// forfeit while one is to come (a warm-up's January: PRD-002 US-201; absent from an older server),
// and that it is full; or, for a code that names nothing, the frame's words
// (C-Edge-Link-leads-nowhere), titled for a link or for a typed code; any other refusal in words.

import type { UseQueryResult } from '@tanstack/react-query';
import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Card, LoadingState, Text, useAnnounce } from '../ui';
import { whoIsInLine } from './group-view';
import { Initials } from './Initials';
import { isInviteGone, refusalWords } from './refusals';
import type { InvitePreview } from './schemas';
import { seasonLabel } from './season';
import { JOIN_COPY, NOWHERE_COPY } from './strings';

const NAME_LEVEL = 3;
const LINE_LEVEL = 2;
const NOTE_LEVEL = 3;

export function PreviewNote({ words }: { readonly words?: string }) {
  useAnnounce(words);
  if (!words) return null;
  return (
    <Text level={NOTE_LEVEL} tone="accent" accessibilityRole="alert">
      {words}
    </Text>
  );
}

function NextSeason({ preview }: { readonly preview: InvitePreview }) {
  const next = preview.nextSeason;
  if (!next) return null;
  return (
    <>
      <Text level={LINE_LEVEL} tone="muted">
        {JOIN_COPY.nextSeason(seasonLabel(next))}
      </Text>
      {next.forfeit === null ? null : (
        <Card padding="space3">
          <Text level={LINE_LEVEL}>{next.forfeit}</Text>
        </Card>
      )}
    </>
  );
}

function Found({ preview }: { readonly preview: InvitePreview }) {
  const { spacing } = useTokens();
  return (
    <Card>
      <View style={{ gap: spacing.space3 }}>
        <Text variant="title" level={NAME_LEVEL} accessibilityRole="header">
          {preview.groupName}
        </Text>
        <Initials names={preview.memberNames} />
        <Text level={LINE_LEVEL} tone="muted">
          {whoIsInLine(preview.memberNames, preview.ownerName, preview.people)}
        </Text>
        {preview.forfeit !== null ? (
          <Card padding="space3">
            <Text level={LINE_LEVEL}>{preview.forfeit}</Text>
          </Card>
        ) : null}
        <NextSeason preview={preview} />
        {preview.full ? (
          <Text level={LINE_LEVEL} tone="warning" accessibilityRole="alert">
            {JOIN_COPY.full}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

function Gone({ fromLink }: { readonly fromLink: boolean }) {
  const { spacing } = useTokens();
  return (
    <Card>
      <View style={{ gap: spacing.space2 }} accessibilityRole="alert">
        <Text variant="title" level={NAME_LEVEL} accessibilityRole="header">
          {fromLink ? NOWHERE_COPY.linkTitle : NOWHERE_COPY.codeTitle}
        </Text>
        <Text level={LINE_LEVEL}>{NOWHERE_COPY.body}</Text>
      </View>
    </Card>
  );
}

export type InvitePreviewBodyProps = {
  readonly preview: UseQueryResult<InvitePreview>;
  /** The code came from a link, not the field: the gone words say "link". */
  readonly fromLink: boolean;
};

export function InvitePreviewBody({ preview, fromLink }: InvitePreviewBodyProps) {
  if (preview.data !== undefined) return <Found preview={preview.data} />;
  if (preview.isError) {
    return isInviteGone(preview.error) ? (
      <Gone fromLink={fromLink} />
    ) : (
      <PreviewNote words={refusalWords(preview.error)} />
    );
  }
  return <LoadingState label={JOIN_COPY.checking} inline />;
}
