// How a move's picture sits on a screen (PRD-004 US-414): whole, in its own shape, as wide as the
// room there is, never larger than it came and never taller than PICTURE_TALLEST (or what the
// player gives it across a room), so a tall one leaves the words in sight. The shape is in the lookup's answer, so the room is kept before the
// picture is read and nothing moves when it arrives. Pure.

export const PICTURE_TALLEST = 320;

export type Shape = Readonly<{ width: number; height: number }>;
export type PictureBox = Readonly<{ width: '100%'; maxWidth: number; aspectRatio: number }>;

export function pictureBox({ width, height }: Shape, tallest = PICTURE_TALLEST): PictureBox {
  const aspectRatio = width / height;
  const maxWidth = Math.round(Math.min(width, tallest * aspectRatio));
  return { width: '100%', maxWidth: Math.max(1, maxWidth), aspectRatio };
}
