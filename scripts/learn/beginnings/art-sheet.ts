// Lays catalog scans (or rendered cards) side by side in one labelled PNG, so many art
// candidates can be looked at in one image. With --grid, each scan is shown 1.5x with a
// coordinate grid in scan pixels, and `imgFile@x,y,w` draws a crop box of the art window's
// shape (h follows from w), which is how a card's `source.crop` is placed.
//
//   npx tsx --env-file=.env.local --tsconfig scripts/learn/tsconfig.json \
//       scripts/learn/beginnings/art-sheet.ts --scans /abs/scans --out /abs/sheet.png [--grid] \
//       <imgFile | imgFile@x,y,w | /abs/rendered.jpg> ...
//
// Scans are fetched into --scans when missing (same cache seed.ts and render.ts read).
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { ART_ASPECT } from "./artCrop";
import { readScan } from "./render";

const argv = process.argv.slice(2);
const opt = (n: string) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : undefined; };
const scanDir = opt("scans"), out = opt("out");
if (!scanDir || !out) throw new Error("need --scans and --out");
const grid = argv.includes("--grid");
const items = argv.filter((a, i) => !a.startsWith("--") && !["--scans", "--out"].includes(argv[i - 1]));

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const LABEL = 26;

async function cell(item: string): Promise<{ img: Buffer; w: number; h: number; label: string }> {
  const [file, box] = item.split("@");
  const buf = file.startsWith("/") ? readFileSync(file) : await readScan(scanDir!, file);
  const label = file.startsWith("/") ? file.split("/").pop()! : item;
  if (!grid) {
    const img = await sharp(buf).resize(345, 495, { fit: "contain", background: "#fff" }).toBuffer();
    return { img, w: 345, h: 495, label };
  }
  const S = 1.5;
  const meta = await sharp(buf).metadata();
  const W = Math.round(meta.width! * S), H = Math.round(meta.height! * S);
  let svg = `<svg width="${W}" height="${H}">`;
  for (let x = 0; x <= meta.width!; x += 25) {
    svg += `<line x1="${x * S}" y1="0" x2="${x * S}" y2="${H}" stroke="#0ff" stroke-opacity="${x % 50 ? 0.3 : 0.7}"/>`;
    if (x % 50 === 0) svg += `<text x="${x * S + 2}" y="12" font-size="11" fill="#ff0" stroke="#000" stroke-width="0.4" font-family="Helvetica">${x}</text>`;
  }
  for (let y = 0; y <= meta.height!; y += 25) {
    svg += `<line x1="0" y1="${y * S}" x2="${W}" y2="${y * S}" stroke="#0ff" stroke-opacity="${y % 50 ? 0.3 : 0.7}"/>`;
    if (y % 50 === 0) svg += `<text x="2" y="${y * S - 2}" font-size="11" fill="#ff0" stroke="#000" stroke-width="0.4" font-family="Helvetica">${y}</text>`;
  }
  if (box) {
    const [x, y, w] = box.split(",").map(Number);
    const h = Math.round(w / ART_ASPECT);
    svg += `<rect x="${x * S}" y="${y * S}" width="${w * S}" height="${h * S}" fill="none" stroke="#f0f" stroke-width="3"/>`;
    console.log(`${file}: crop { "x": ${x}, "y": ${y}, "w": ${w}, "h": ${h} }`);
  }
  svg += "</svg>";
  const img = await sharp(buf).resize(W, H).composite([{ input: Buffer.from(svg) }]).toBuffer();
  return { img, w: W, h: H, label };
}

async function main() {
  const cells = [];
  for (const item of items) cells.push(await cell(item));
  const cols = Math.min(grid ? 4 : 6, cells.length);
  const cw = Math.max(...cells.map((c) => c.w)), ch = Math.max(...cells.map((c) => c.h)) + LABEL;
  const comps = cells.flatMap((c, i) => {
    const left = (i % cols) * cw, top = Math.floor(i / cols) * ch;
    const label = Buffer.from(`<svg width="${cw}" height="${LABEL}"><rect width="100%" height="100%" fill="#111"/>` +
      `<text x="6" y="18" font-size="15" font-family="Helvetica" fill="#fff">${i + 1}. ${esc(c.label)}</text></svg>`);
    return [{ input: label, left, top }, { input: c.img, left, top: top + LABEL }];
  });
  await sharp({ create: { width: cols * cw, height: Math.ceil(cells.length / cols) * ch, channels: 3, background: "#fff" } })
    .composite(comps).png().toFile(out!);
  console.log(`wrote ${out}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
