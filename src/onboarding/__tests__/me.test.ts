// GET /v1/me with photos (US-209): the photos consent and what the server offers read from a new
// server, and an answer from a server before photos still reads, with photos not agreed and Chef
// reading no picture.

import { describe, expect, it } from 'vitest';

import { MeSchema } from '../me';
import { ME_READY } from './fake-server';

describe('the person, with photos', () => {
  it('reads consent.photos and capabilities.chefPhotos', () => {
    const me = MeSchema.parse({
      ...ME_READY,
      consent: { agreed: true, version: '2027-02', current: '2027-02', photos: true },
      capabilities: { chefPhotos: true },
    });
    expect(me.consent.photos).toBe(true);
    expect(me.capabilities).toEqual({ chefPhotos: true });
  });

  it('reads an answer from before photos: photos not agreed, Chef reads no picture', () => {
    const me = MeSchema.parse(ME_READY);
    expect(me.consent.photos).toBe(false);
    expect(me.capabilities).toEqual({ chefPhotos: false });
  });

  it('reads consent.health from a new server, and its absence from an older one', () => {
    const consent = { agreed: true, version: '2027-03', current: '2027-03', photos: true };
    expect(
      MeSchema.parse({ ...ME_READY, consent: { ...consent, health: true } }).consent.health,
    ).toBe(true);
    expect(MeSchema.parse(ME_READY).consent.health).toBeUndefined();
    expect(
      MeSchema.parse({ ...ME_READY, consent: { ...consent, health: 'yes' } }).consent.health,
    ).toBeUndefined();
  });

  it('reads a broken capabilities field as off, never failing the person', () => {
    expect(MeSchema.parse({ ...ME_READY, capabilities: 'yes' }).capabilities.chefPhotos).toBe(
      false,
    );
    expect(
      MeSchema.parse({ ...ME_READY, capabilities: { chefPhotos: 1 } }).capabilities.chefPhotos,
    ).toBe(false);
  });
});
