// Training together's words (PRD-009 US-903).

/** The chat's line at a room's end: the workout named, or not when its title is held back. */
export const TOGETHER_LINE_COPY = Object.freeze({
  trained: (names: string, title: string) => `${names} trained together: ${title}.`,
  trainedOnly: (names: string) => `${names} trained together.`,
});
