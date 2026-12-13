// Whether AppState's status is on screen, kept from the template's live connection (which went
// with the live events): the API's return-to-front refetch (src/api/app-focus.ts) asks it.

/** AppState's status: 'background' (and an iOS extension's) is away; anything else is on screen. */
export function isForeground(appState: string): boolean {
  return appState !== 'background' && appState !== 'extension';
}
