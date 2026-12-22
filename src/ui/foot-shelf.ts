// The bar at the foot is one bar (PRD-008): on a place with something held above the tabs (Today's
// "Thinking about a drink?", a chat's message box) that shelf draws the bar's top, its corners and
// its shadow, and the tab bar carries straight on below it. A screen holds the shelf while it is on
// screen (use-foot-shelf.ts); the tab bar asks for the place it shows. Kept here, not in the router,
// as the shelf is a screen's and the bar is the shell's. Pure: no renderer.

type Hold = Readonly<{ place: string }>;

let holds: readonly Hold[] = [];
const listeners = new Set<() => void>();

function change(next: readonly Hold[]): void {
  holds = next;
  listeners.forEach((tell) => tell());
}

/**
 * Holds a shelf on a place; the answer lets go of that hold alone, so one screen leaving never
 * takes away the shelf of the one that came in its place.
 */
export function holdShelf(place: string): () => void {
  const hold: Hold = Object.freeze({ place });
  change([...holds, hold]);
  return () => change(holds.filter((each) => each !== hold));
}

export function hasShelf(place: string): boolean {
  return holds.some((hold) => hold.place === place);
}

export function watchShelves(tell: () => void): () => void {
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
  };
}
