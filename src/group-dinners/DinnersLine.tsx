// The chat's "Sam shared the week's dinners." line, made a way to that week. Against a server
// without a group's dinners it stays a line.

import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable } from 'react-native';

import { groupDinnersPath } from './paths';
import { GROUP_DINNERS_LINE_COPY } from './strings';
import { useGroupDinnersOffered } from './use-group-dinners';

export function DinnersLine({ week, children }: Readonly<{ week: string; children: ReactNode }>) {
  const router = useRouter();
  if (!useGroupDinnersOffered()) return <>{children}</>;
  return (
    <Pressable
      onPress={() => router.push(groupDinnersPath(week))}
      accessibilityRole="button"
      accessibilityHint={GROUP_DINNERS_LINE_COPY.hint}
    >
      {children}
    </Pressable>
  );
}
