// The other app the offer card names (docs/api.md GET /v1/me `offer`, The offer; PRD-003 US-306):
// its name and its store pages, from the server's settings, or null. Read at the boundary and
// never failing the person: a broken field reads as no offer. Which page this phone opens is
// storePageOf's (src/navigation/links-out.ts), which takes only apps.apple.com and
// play.google.com. Pure.

import { z } from 'zod';

import { storePageOf } from '../navigation/links-out';

const NAME_MOST = 60;
const ADDRESS_MOST = 500;

const Address = z.string().max(ADDRESS_MOST).nullable().catch(null);

export const OfferSchema = z
  .object({
    name: z.string().trim().min(1).max(NAME_MOST),
    iosUrl: Address,
    androidUrl: Address,
  })
  .nullable()
  .optional()
  .catch(null)
  .transform((offer) => offer ?? null);

export type Offer = z.infer<typeof OfferSchema>;

export type PhoneKind = 'ios' | 'android';

/** What the card names and opens on this phone: null without an offer or a page for this phone. */
export type OfferLink = Readonly<{ name: string; address: string }>;

export function offerLinkOf(offer: Offer, phone: PhoneKind): OfferLink | null {
  if (offer === null) return null;
  const address = storePageOf(phone === 'ios' ? offer.iosUrl : offer.androidUrl, phone);
  return address === null ? null : { name: offer.name, address };
}
