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

/** The 1995 frame draws a thin white keyline round the picture, and the scans do not all sit
 *  at the same offset, so a fixed rectangle catches the keyline on some cards (a white strip
 *  down one side of the art). This finds the keyline near the crop's left, right and top edges
 *  and moves the crop just inside it, keeping the art window's shape. A scan without a
 *  keyline (a later frame) comes back unchanged. */
export async function insideKeyline(scan: Buffer, crop: Crop): Promise<Crop> {
  const { data, info } = await sharp(scan).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const white = (x: number, y: number) => {
    const i = (y * info.width + x) * info.channels;
    return Math.min(data[i], data[i + 1], data[i + 2]) > 200;
  };
  const REACH = 9;   // how far either side of the crop's edge the keyline may be
  const SOLID = 0.7; // share of the edge that must be white to count as the keyline
  const y0 = crop.y + Math.round(crop.h * 0.3), y1 = crop.y + Math.round(crop.h * 0.9);
  const colIsLine = (x: number) => {
    let n = 0;
    for (let y = y0; y < y1; y++) if (white(x, y)) n++;
    return n / (y1 - y0) >= SOLID;
  };
  // Clear of the old stat badge, which covers the keyline at the top left.
  const x0 = crop.x + Math.round(crop.w * 0.4), x1 = crop.x + Math.round(crop.w * 0.9);
  const rowIsLine = (y: number) => {
    let n = 0;
    for (let x = x0; x < x1; x++) if (white(x, y)) n++;
    return n / (x1 - x0) >= SOLID;
  };
  const clampX = (x: number) => Math.max(0, Math.min(info.width - 1, x));
  const clampY = (y: number) => Math.max(0, Math.min(info.height - 1, y));

  let left = crop.x, right = crop.x + crop.w, top = crop.y;
  for (let x = clampX(crop.x + REACH); x >= clampX(crop.x - REACH); x--) {
    if (colIsLine(x)) { left = x + 2; break; }
  }
  for (let x = clampX(crop.x + crop.w - 1 - REACH); x <= clampX(crop.x + crop.w - 1 + REACH); x++) {
    if (colIsLine(x)) { right = x - 1; break; }
  }
  for (let y = clampY(crop.y + REACH); y >= clampY(crop.y - REACH); y--) {
    if (rowIsLine(y)) { top = y + 2; break; }
  }
  left = Math.max(left, crop.x);
  right = Math.min(right, crop.x + crop.w);
  top = Math.max(top, crop.y);
  const w = right - left;
  // Keep the crop's own shape; the height comes off the bottom.
  const h = Math.min(crop.y + crop.h - top, Math.round(w * (crop.h / crop.w)));
  return { x: left, y: top, w, h };
}

async function enlarge(scan: Buffer, wanted: Crop, w: number, h: number): Promise<Buffer> {
  const crop = await insideKeyline(scan, wanted);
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
export function cropArt(scan: Buffer, crop: Crop): Promise<Buffer> {
  return enlarge(scan, crop, ART_OUT.w, ART_OUT.h);
}

/** The whole picture, enlarged the same way, for re-cropping later. `whole` is for a scan
 *  from a later frame, whose picture sits somewhere else. */
export function fullArt(scan: Buffer, whole: Crop = FULL_ART): Promise<Buffer> {
  return enlarge(scan, whole, whole.w * FULL_ART_SCALE, whole.h * FULL_ART_SCALE);
}
