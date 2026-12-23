// The dot board's dots as the app draws its own (src/charts/lamps-model.ts), each drawn once as a
// stamp and stamped wherever it is wanted: a lamp, brightest near its top; the light round it; and a
// hole, dark at its top, its lip catching the light from straight above.

const SIZE = 64;
const MID = SIZE / 2;
/** The lip of a hole, as a part of its radius. */
const LIP = MID * 0.2;

function stamp(draw) {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  draw(canvas.getContext('2d'));
  return canvas;
}

function round(ctx, radius) {
  ctx.beginPath();
  ctx.arc(MID, MID, radius, 0, Math.PI * 2);
}

/** A fill from the stamp's top down, through `stops` of [offset, colour]. */
function down(ctx, stops) {
  const fill = ctx.createLinearGradient(0, 0, 0, SIZE);
  stops.forEach(([offset, colour]) => fill.addColorStop(offset, colour));
  return fill;
}

/** One soft disc of light a colour, under each lit dot. */
export const glowOf = (colour) =>
  stamp((ctx) => {
    const fade = ctx.createRadialGradient(MID, MID, 0, MID, MID, MID);
    fade.addColorStop(0, '#000f');
    fade.addColorStop(1, '#0000');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, SIZE, SIZE);
    // The fade is a mask over the flat colour, so the light thins out without going grey.
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, SIZE, SIZE);
  });

export const lampOf = ({ top, low }) =>
  stamp((ctx) => {
    const lit = SIZE * 0.32;
    const fill = ctx.createRadialGradient(MID, lit, 0, MID, lit, SIZE * 0.7);
    fill.addColorStop(0, top);
    fill.addColorStop(1, low);
    ctx.fillStyle = fill;
    round(ctx, MID);
    ctx.fill();
  });

/** By night the lip is lit at the foot of the hole; by day at its head. Colours are #RRGGBB. */
export const holeOf = ({ top, well, edge }, night) =>
  stamp((ctx) => {
    const clear = `${edge}00`;
    ctx.fillStyle = down(ctx, [[0, top], [night ? 0.75 : 0.6, well]]);
    round(ctx, MID - LIP / 2);
    ctx.fill();
    ctx.lineWidth = LIP;
    ctx.strokeStyle = down(ctx, night ? [[0.35, clear], [1, edge]] : [[0, edge], [0.65, clear]]);
    ctx.stroke();
  });
