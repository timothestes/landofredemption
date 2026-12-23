import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { foilPicture } from '../foilLook';

async function pixelsOf(gray: number) {
  const art = await sharp({ create: { width: 345, height: 495, channels: 3, background: { r: gray, g: gray, b: gray } } })
    .jpeg().toBuffer();
  const { data, info } = await sharp(await foilPicture(art)).raw().toBuffer({ resolveWithObject: true });
  expect([info.width, info.height, info.channels]).toEqual([345, 495, 3]);
  return data;
}

describe('foilPicture', () => {
  it('leaves black ink black', async () => {
    const black = await pixelsOf(0);
    expect(black.reduce((a, b) => Math.max(a, b), 0)).toBeLessThan(12);
  });

  it('shows on white art', async () => {
    const white = await pixelsOf(255);
    const at = (u: number, v: number) => white[(Math.round(v * 495) * 345 + Math.round(u * 345)) * 3];
    expect(at(0.95, 0.5)).toBeLessThan(235); // away from the light
    expect(at(0.45, 0.35)).toBeGreaterThan(245); // in it
  });
});
