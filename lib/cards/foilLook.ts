// SERVER-ONLY (sharp). Makes the picture of a foil copy from the regular card's art.
import sharp from 'sharp';

/**
 * How it is made to look like foil and not like paint on the art:
 * - The card goes a little darker away from the light, so the light has somewhere
 *   to show, even on white art.
 * - The light is a color dodge, so it comes through light ink and leaves black ink
 *   black, the way foil does under print.
 * - It is one soft patch with pale color where it falls off. Not even, saturated
 *   stripes.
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

interface Layers {
  shade: Float32Array;
  tint: Float32Array;
  tintAlpha: Float32Array;
  glow: Float32Array;
}

let layers: Layers | null = null;
function foilLayers(): Layers {
  if (layers) return layers;
  const shade = new Float32Array(W * H * 3);
  const tint = new Float32Array(W * H * 3);
  const tintAlpha = new Float32Array(W * H);
  const glow = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const [u, v, i] = [x / W, y / H, y * W + x];
      const t = along(u, v);
      const k = amount(u, v);
      const s = mix(1, mix(0.74, 1, light(t, 0.25)), k);
      shade.set([s, s, mix(s, 1, 0.12)], i * 3);
      tint.set(spectrum(t * 1.4 + 0.3, 0.6), i * 3);
      tintAlpha[i] = 0.45 * k * light(t, 0.42);
      glow.set(spectrum(t * 2.1 - 0.35, 0.6).map((c) => k * (0.13 * light(t, 0.07) + 0.27 * light(t, 0.2) * c)), i * 3);
    }
  }
  layers = { shade, tint, tintAlpha, glow };
  return layers;
}

// The blend modes as CSS and canvas define them. sharp's own come out visibly weaker.
function softLight(b: number, s: number): number {
  if (s <= 0.5) return b - (1 - 2 * s) * b * (1 - b);
  const d = b <= 0.25 ? ((16 * b - 12) * b + 4) * b : Math.sqrt(b);
  return b + (2 * s - 1) * (d - b);
}
const colorDodge = (b: number, s: number) => (b === 0 ? 0 : s >= 1 ? 1 : Math.min(1, b / (1 - s)));

/** The foil copy's picture, as a JPEG, from the regular card's image. */
export async function foilPicture(art: Buffer): Promise<Buffer> {
  const pixels = await sharp(art).resize(W, H, { fit: 'fill' }).removeAlpha().toColourspace('srgb').raw().toBuffer();
  const { shade, tint, tintAlpha, glow } = foilLayers();
  for (let i = 0; i < pixels.length; i++) {
    const shaded = (pixels[i] / 255) * shade[i];
    const tinted = mix(shaded, softLight(shaded, tint[i]), tintAlpha[Math.floor(i / 3)]);
    pixels[i] = Math.round(colorDodge(tinted, glow[i]) * 255);
  }
  return sharp(pixels, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 90 }).toBuffer();
}
