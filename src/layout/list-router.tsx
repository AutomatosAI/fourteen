// The router of a list beside what it opens (the iPad standard, T4): a row's push opens beside the
// list when there is room for both, and on its own screen otherwise. A row is marked while its
// page is the one beside it. With no list-and-item frame around it, this is the app's router.

import { useRouter } from 'expo-router';
import { createContext, useContext, type ReactNode } from 'react';

type Beside = Readonly<{
  /** Opens a path beside the list. */
  open: (path: string) => void;
  /** The path of what stands beside it, or null. */
  marked: string | null;
}>;

const BesideContext = createContext<Beside | null>(null);

export function BesideList({
  beside,
  children,
}: Readonly<{ beside: Beside | null; children: ReactNode }>) {
  return <BesideContext.Provider value={beside}>{children}</BesideContext.Provider>;
}

export function useListRouter() {
  const router = useRouter();
  const beside = useContext(BesideContext);
  return {
    push: (path: string) => (beside === null ? router.push(path) : beside.open(path)),
    marks: (path: string): boolean => beside?.marked === path,
  };
}
