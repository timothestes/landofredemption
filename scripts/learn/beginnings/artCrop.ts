// Cuts a teaching card's art out of a catalog scan and enlarges it for the Forge art window.
// The catalog scans are 345x495, so the art is about 280 px wide at the source; the window is
// 600x548.5 in the 750x1050 render. We store the art at twice the window so the Studio preview
// has something to show on a dense screen, knowing the detail stops at the scan.
import sharp from "sharp";
import { RECTS } from "@/app/forge/lib/frameGeometry";

export type Crop = { x: number; y: number; w: number; h: number };

export const ART_OUT = { w: Math.round(RECTS.art.w * 2), h: Math.round(RECTS.art.h * 2) };
export const ART_ASPECT = RECTS.art.w / RECTS.art.h;

/** The whole picture on a 1995 card, which all share one frame: everything inside the white
 *  keyline and above the scroll. The old stat badge sits over its top left corner. This is
 *  what the Studio gets as the image to crop from. */
export const FULL_ART: Crop = { x: 33, y: 47, w: 280, h: 310 };
const FULL_ART_SCALE = 4;

/** The early frames draw a thin pale keyline round the picture (white in 1995, cream by
 *  Warriors), and the scans do not all sit at the same offset, so a fixed rectangle catches
 *  the keyline on some cards: a pale strip down one side of the art. This looks near the
 *  crop's left, right and top edges for a bright line with the darker card border just
 *  outside it, and moves the crop inside that line, keeping the art window's shape. It can
 *  cost a card two or three pixels of picture where the art itself is bright at the edge.
 *  Pass `keyline: false` for a scan from a later frame, which has no such line. */
export async function insideKeyline(scan: Buffer, crop: Crop): Promise<Crop> {
  const { data, info } = await sharp(scan).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const dark = (x: number, y: number) => {
    const i = (y * info.width + x) * info.channels;
    return Math.min(data[i], data[i + 1], data[i + 2]);
  };
  const REACH = 9;   // how far either side of the crop's edge the keyline may be
  const BRIGHT = 150; // a keyline is at least this bright in its darkest channel
  const DROP = 40;    // and the border two pixels further out is at least this much darker
  const inX = (x: number) => x >= 0 && x < info.width;
  const inY = (y: number) => y >= 0 && y < info.height;
  const y0 = crop.y + Math.round(crop.h * 0.3), y1 = crop.y + Math.round(crop.h * 0.9);
  const col = (x: number) => {
    let sum = 0;
    for (let y = y0; y < y1; y++) sum += dark(x, y);
    return sum / (y1 - y0);
  };
  // Clear of the old stat badge, which covers the keyline at the top left.
  const x0 = crop.x + Math.round(crop.w * 0.4), x1 = crop.x + Math.round(crop.w * 0.9);
  const row = (y: number) => {
    let sum = 0;
    for (let x = x0; x < x1; x++) sum += dark(x, y);
    return sum / (x1 - x0);
  };

  // Walks from inside the picture towards the card's edge (`out` is -1 or +1) and returns the
  // first clean picture pixel on that side, or null when there is no keyline in reach. The
  // line is found by its outer side, where it meets the border; then we walk back in to
  // where it ends, because its width varies from one pixel to six between scans.
  const MAX_LINE = 8, INNER_DROP = 30;
  const firstPicturePixel = (
    val: (i: number) => number, ok: (i: number) => boolean, from: number, to: number, out: -1 | 1,
  ): number | null => {
    for (let i = from; out < 0 ? i >= to : i <= to; i += out) {
      if (!ok(i) || !ok(i + 2 * out)) continue;
      const line = val(i);
      if (line < BRIGHT || line - val(i + 2 * out) < DROP) continue;
      for (let k = 1; k <= MAX_LINE; k++) {
        const j = i - k * out;
        if (!ok(j)) break;
        // j is the blended pixel where line meets picture; the one after it is clean.
        if (line - val(j) >= INNER_DROP) return j - out;
      }
      return i - 3 * out; // the picture is as bright as the line here: take the usual width
    }
    return null;
  };

  const l = firstPicturePixel(col, inX, crop.x + REACH, crop.x - REACH, -1);
  const r = firstPicturePixel(col, inX, crop.x + crop.w - 1 - REACH, crop.x + crop.w - 1 + REACH, 1);
  const t = firstPicturePixel(row, inY, crop.y + REACH, crop.y - REACH, -1);
  const left = Math.max(l ?? crop.x, crop.x);
  const right = Math.min(r === null ? crop.x + crop.w : r + 1, crop.x + crop.w);
  const top = Math.max(t ?? crop.y, crop.y);
  const w = right - left;
  // Keep the crop's own shape; the height comes off the bottom.
  const h = Math.min(crop.y + crop.h - top, Math.round(w * (crop.h / crop.w)));
  return { x: left, y: top, w, h };
}

async function enlarge(scan: Buffer, wanted: Crop, w: number, h: number, keyline: boolean): Promise<Buffer> {
  const crop = keyline ? await insideKeyline(scan, wanted) : wanted;
  return sharp(scan)
    .extract({ left: crop.x, top: crop.y, width: crop.w, height: crop.h })
    // A light median first: the scans carry print-screen dots and JPEG blocks, and enlarging
    // them 4x makes both louder than the picture.
    .median(3)
    .resize(w, h, { fit: "cover", kernel: "lanczos3" })
    .sharpen({ sigma: 1.1, m1: 0.6, m2: 1.6 })
    .jpeg({ quality: 92, chromaSubsampling: "4:4:4" })
    .toBuffer();
}

/** Crop `scan` to `crop` (source pixels) and enlarge to ART_OUT. The crop's own aspect should
 *  already match the art window; `fit: cover` trims the odd pixel if it does not. */
export function cropArt(scan: Buffer, crop: Crop, keyline = true): Promise<Buffer> {
  return enlarge(scan, crop, ART_OUT.w, ART_OUT.h, keyline);
}

/** The whole picture, enlarged the same way, for re-cropping later. `whole` is for a scan
 *  from a later frame, whose picture sits somewhere else. */
export function fullArt(scan: Buffer, whole: Crop = FULL_ART, keyline = true): Promise<Buffer> {
  return enlarge(scan, whole, whole.w * FULL_ART_SCALE, whole.h * FULL_ART_SCALE, keyline);
}
