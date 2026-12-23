// SERVER-ONLY (sharp). Makes the picture of a foil copy from the regular card's art.
import sharp, { type Blend } from 'sharp';

/**
 * How it is made to look like foil and not like paint on the art:
 * - The card goes a little darker away from the light, so the light has somewhere
 *   to show, even on white art.
 * - The light is a color dodge, so it comes through light ink and leaves black ink
 *   black, the way foil does under print.
 * - It is one soft patch crossing fine brushed lines, with pale color that drifts
 *   across the card. Not even, saturated stripes.
 * - It fades out over the brigade icon, whose color matters, and the ability text.
 */
const W = 345;
const H = 495;

type Rgb = [number, number, number];
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function hash(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function noise(x: number, y: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const f = smooth(0, 1, x - i);
  const g = smooth(0, 1, y - j);
  return mix(mix(hash(i, j), hash(i + 1, j), f), mix(hash(i, j + 1), hash(i + 1, j + 1), f), g);
}

const spectrum = (h: number, saturation: number): Rgb =>
  [0, 1 / 3, 2 / 3].map((o) => 1 - saturation + saturation * (0.5 + 0.5 * Math.cos(2 * Math.PI * (h - o)))) as Rgb;

/** Position along the light's direction, bent slightly so no edge is ruler straight. */
const along = (u: number, v: number) =>
  u * 0.78 + v * 0.62 + 0.05 * Math.sin(v * 4.2 + 0.6) + 0.05 * (noise(u * 2.2 + 3, v * 3 + 7) - 0.5);
/** The patch of light: 1 at its middle, 0 far from it. */
const light = (t: number, width: number) => Math.exp(-(((t - 0.56) / width) ** 2));
/** How much foil shows: less over the brigade icon and the ability text. */
const amount = (u: number, v: number) =>
  (1 - 0.75 * smooth(0.32, 0.2, u) * smooth(0.2, 0.12, v)) *
  mix(1, 0.3, smooth(0.56, 0.64, v) * smooth(0.99, 0.95, v));

function layer(channels: 3 | 4, pixel: (u: number, v: number, x: number, y: number) => number[]): Buffer {
  const out = Buffer.alloc(W * H * channels);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = pixel(x / W, y / H, x, y);
      for (let c = 0; c < channels; c++) out[(y * W + x) * channels + c] = Math.round(clamp(p[c]) * 255);
    }
  }
  return out;
}

const raw = (input: Buffer, channels: 3 | 4, blend: Blend) => ({ input, raw: { width: W, height: H, channels }, blend });

let layers: ReturnType<typeof raw>[] | null = null;
function foilLayers() {
  layers ??= [
    raw(layer(3, (u, v) => {
      const s = mix(1, mix(0.76, 1, light(along(u, v), 0.3)), amount(u, v));
      return [s, s, mix(s, 1, 0.1)];
    }), 3, 'multiply'),
    raw(layer(4, (u, v) => [...spectrum(along(u, v) * 1.25 + 0.3, 0.6), 0.42 * amount(u, v)]), 4, 'soft-light'),
    raw(layer(3, (u, v, x, y) => {
      const t = along(u, v);
      const line = noise((x + y * 0.55) * 0.9, (y - x * 0.55) * 0.03) ** 2;
      const strength = amount(u, v) * (0.3 + 0.7 * light(t, 0.24)) * (0.09 + 0.56 * line);
      return spectrum(t * 1.8 - 0.1, 0.55).map((c) => c * strength);
    }), 3, 'colour-dodge'),
  ];
  return layers;
}

/** The foil copy's picture, as a JPEG, from the regular card's image. */
export async function foilPicture(art: Buffer): Promise<Buffer> {
  // Normalized first, so the layers always meet plain three-channel sRGB.
  const base = await sharp(art).resize(W, H, { fit: 'fill' }).removeAlpha().toColourspace('srgb').png().toBuffer();
  return sharp(base).composite(foilLayers()).flatten().jpeg({ quality: 90 }).toBuffer();
}
