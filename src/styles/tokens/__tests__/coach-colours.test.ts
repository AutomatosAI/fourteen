// Physio's and Sleep's colours (PRD-003 US-304), in every look and scheme: in a coloured look each
// stands apart from the other coaches, from each other, and from a dry day, a session and the
// crown, by a distance an eye tells (OKLab, below); in Classic each is the ink, as the first three
// are, so its name tells it apart. That each reads at AA on its bubble and on a card is the role
// contrast test's (src/styles/__tests__/role-contrast.test.ts). Every coach has an ink.

import { describe, expect, it } from 'vitest';

import { COACH_INK } from '../../../coaches/inks';
import { COACHES } from '../../../coaches/coaches';
import { LOOK_IDS, LOOK_ROLES, tokensFor } from '..';
import type { FourteenRoleName } from '../fourteen-roles';

const SCHEMES = ['light', 'dark'] as const;
const COLOURED = LOOK_IDS.filter((look) => look !== 'classic');
const NEW_COACHES = ['coachPhysio', 'coachSleep'] as const;
const OTHERS: readonly FourteenRoleName[] = [
  'coachAuto',
  'coachTrainer',
  'coachChef',
  'dry',
  'session',
  'crown',
];
/** Two colours this far apart in OKLab are told apart at a glance. */
const APART = 0.1;

const channel = (hex: string, at: number) => Number.parseInt(hex.slice(at, at + 2), 16) / 255;
const linear = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

/** A "#RRGGBB" colour in OKLab. */
function oklab(hex: string): readonly [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((at) => linear(channel(hex, at))) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const apart = (a: string, b: string) => {
  const [x, y] = [oklab(a), oklab(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};

describe('Physio and Sleep, in a coloured look', () => {
  it.each(COLOURED)(
    '%s: each stands apart from the other coaches, the days and the crown',
    (look) => {
      const close = SCHEMES.flatMap((scheme) => {
        const roles = LOOK_ROLES[look][scheme];
        return NEW_COACHES.flatMap((coach) =>
          [...OTHERS, ...NEW_COACHES.filter((other) => other !== coach)]
            .filter((other) => apart(roles[coach], roles[other]) < APART)
            .map((other) => `${scheme} ${coach} ~ ${other}`),
        );
      });
      expect(close).toEqual([]);
    },
  );
});

describe('Physio and Sleep, in Classic', () => {
  it.each(SCHEMES)('%s: each is the ink, as the first three are', (scheme) => {
    const roles = LOOK_ROLES.classic[scheme];
    const ink = tokensFor('classic', scheme).colours.foreground;
    expect([roles.coachPhysio, roles.coachSleep]).toEqual([ink, ink]);
  });
});

describe('every coach', () => {
  it('has an ink of its own role', () => {
    expect(Object.keys(COACH_INK).sort()).toEqual([...COACHES].sort());
    expect(new Set(Object.values(COACH_INK)).size).toBe(COACHES.length);
  });
});
