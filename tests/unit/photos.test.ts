import { describe, expect, it } from 'vitest';
import { photoOf, THINGS } from '../../src/data/demoSeed';
import credits from '../../src/data/photos/credits.json';

describe('demo photos', () => {
  it('shows a photo of every item except the ID card', () => {
    expect(Object.keys(THINGS).filter((thing) => !photoOf(thing))).toEqual(['id-card']);
  });

  it('credits every photo, and nothing else', () => {
    const files = Object.keys(import.meta.glob('../../src/data/photos/*.webp')).map((path) => path.replace(/.*\/|\.webp$/g, ''));
    expect(credits.map((photo) => photo.file).sort()).toEqual(files.sort());
    for (const photo of credits) expect(photo.by && photo.title && photo.url.startsWith('https://')).toBeTruthy();
  });
});
