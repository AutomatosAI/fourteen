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
    expect(me.capabilities.chefPhotos).toBe(true);
  });

  it('reads an answer from before photos: photos not agreed, Chef reads no picture', () => {
    const me = MeSchema.parse(ME_READY);
    expect(me.consent.photos).toBe(false);
    expect(me.capabilities).toEqual({ chefPhotos: false, coaches: ['auto', 'trainer', 'chef'] });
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

describe('the person, with five coaches and the offer (PRD-003 US-304, US-306)', () => {
  const FIVE = ['auto', 'trainer', 'chef', 'physio', 'sleep'];

  it('reads the coaches the server has, in its order', () => {
    const me = MeSchema.parse({ ...ME_READY, capabilities: { chefPhotos: false, coaches: FIVE } });
    expect(me.capabilities.coaches).toEqual(FIVE);
  });

  it('reads a server before the field as the first three', () => {
    const me = MeSchema.parse({ ...ME_READY, capabilities: { chefPhotos: true } });
    expect(me.capabilities.coaches).toEqual(['auto', 'trainer', 'chef']);
    expect(me.capabilities.chefPhotos).toBe(true);
  });

  it('leaves out a coach this build does not know, and a name twice', () => {
    const coaches = ['auto', 'nurse', 'trainer', 'chef', 'sleep', 'sleep'];
    const me = MeSchema.parse({ ...ME_READY, capabilities: { chefPhotos: false, coaches } });
    expect(me.capabilities.coaches).toEqual(['auto', 'trainer', 'chef', 'sleep']);
  });

  it('reads a broken coaches field as the first three, never failing the person', () => {
    const me = MeSchema.parse({ ...ME_READY, capabilities: { chefPhotos: true, coaches: 'all' } });
    expect(me.capabilities).toEqual({ chefPhotos: true, coaches: ['auto', 'trainer', 'chef'] });
  });

  it('reads the offer, and no offer when it is null, absent or broken', () => {
    const offer = {
      name: 'The other app',
      iosUrl: 'https://apps.apple.com/app/id1',
      androidUrl: null,
    };
    expect(MeSchema.parse({ ...ME_READY, offer }).offer).toEqual(offer);
    expect(MeSchema.parse({ ...ME_READY, offer: null }).offer).toBeNull();
    expect(MeSchema.parse(ME_READY).offer).toBeNull();
    expect(MeSchema.parse({ ...ME_READY, offer: { name: '' } }).offer).toBeNull();
  });
});
