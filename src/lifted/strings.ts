// User-facing copy for what you lifted (PRD-002 US-204): on a move of a workout's main part.

export const LIFTED_COPY = Object.freeze({
  field: 'Kilos used',
  helper: 'Kept on this phone only. Nobody else sees it.',
  lastTime: (kilos: string) => `Last time: ${kilos}`,
  problem: 'Type the kilos as a number, like 20 or 22.5.',
});
