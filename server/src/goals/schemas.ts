// The goal routes' bodies, checked with zod (http/body.ts). A title follows the forfeit's one-line
// rule at 40 characters (text/names.ts); money is a sign and whole units of it, never pence.

import { z } from 'zod';

import { isOneLine } from '../text/names.js';

export const CURRENCIES = ['€', '£', '$'] as const;
export type Currency = (typeof CURRENCIES)[number];

const TITLE_MAX_CHARS = 40;
export const MONEY_MAX = 100_000;

const title = z
  .string()
  .transform((value) => value.trim().normalize('NFC'))
  .refine((value) => isOneLine(value, TITLE_MAX_CHARS));

export const goalBody = z.strictObject({
  title,
  currency: z.enum(CURRENCIES),
  target: z.number().int().min(1).max(MONEY_MAX).nullable(),
});
export type NewGoal = z.infer<typeof goalBody>;

export const goalShareBody = z.strictObject({
  amount: z.number().int().min(0).max(MONEY_MAX),
  currency: z.enum(CURRENCIES),
  start: z.literal(true).optional(),
});
export type SentShare = z.infer<typeof goalShareBody>;
