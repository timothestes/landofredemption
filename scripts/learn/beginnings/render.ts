// Renders the Beginnings teaching cards from a local card list, through the same renderer the
// play surfaces use for Forge cards (renderCard.ts). No DB and no Blob: this is the local look
// at a card before, or without, saving it to the Forge.
//
//   npx tsx --tsconfig scripts/learn/tsconfig.json scripts/learn/beginnings/render.ts \
//       --cards scripts/learn/beginnings/cards.json --scans /abs/scans --fonts /abs/fonts \
//       --out /abs/out [--only key,key] [--year 2026]
//
// --scans is a cache of catalog scans (fetched when missing); --fonts holds the licensed title
// and stat faces (SYMPHOBL.TTF, grail.ttf), without which the render falls back to the open
// ones and says so.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { renderCardImage, type RenderIO } from "@/app/forge/lib/renderCard";
import type { DesignCard } from "@/app/forge/lib/designCard";
import { cropArt, type Crop } from "./artCrop";

export type BeginningsCard = {
  key: string;
  /** `crop` is what the card shows; `whole` is the full picture on a scan that is not in the
   *  1995 frame (artCrop.ts knows where that frame keeps it). */
  source: { imgFile: string; crop: Crop; whole?: Crop; /** false: a later frame, no pale line round the art. */ keyline?: boolean };
  data: DesignCard;
};

function arg(name: string, def?: string): string {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0 || i + 1 >= process.argv.length) {
    if (def !== undefined) return def;
    throw new Error(`missing --${name}`);
  }
  return process.argv[i + 1];
}

const FONT_FILES = { title: "SYMPHOBL.TTF", stat: "grail.ttf" } as const;

export async function readScan(scanDir: string, imgFile: string): Promise<Buffer> {
  const file = path.join(scanDir, `${imgFile}.jpg`);
  if (existsSync(file)) return readFileSync(file);
  const base = process.env.NEXT_PUBLIC_BLOB_BASE_URL;
  if (!base) throw new Error(`scan ${imgFile} is not cached and NEXT_PUBLIC_BLOB_BASE_URL is not set`);
  const res = await fetch(`${base}/card-images/${encodeURIComponent(imgFile)}.jpg`);
  if (!res.ok) throw new Error(`scan ${imgFile}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  mkdirSync(scanDir, { recursive: true });
  writeFileSync(file, buf);
  return buf;
}

async function main() {
  const cards: BeginningsCard[] = JSON.parse(readFileSync(arg("cards"), "utf8"));
  const scanDir = arg("scans");
  const fontDir = arg("fonts");
  const outDir = arg("out");
  const year = Number(arg("year", "2026"));
  const only = arg("only", "").split(",").filter(Boolean);
  mkdirSync(path.join(outDir, "art"), { recursive: true });

  const art = new Map<string, Buffer>();
  const io: RenderIO = {
    readPrivateFont: async (face) => {
      const file = path.join(fontDir, FONT_FILES[face]);
      return existsSync(file) ? readFileSync(file) : null;
    },
    readArt: async (key) => art.get(key) ?? null,
  };

  let degraded = 0;
  for (const c of cards) {
    if (only.length && !only.includes(c.key)) continue;
    const cropped = await cropArt(await readScan(scanDir, c.source.imgFile), c.source.crop, c.source.keyline !== false);
    art.set(c.key, cropped);
    writeFileSync(path.join(outDir, "art", `${c.key}.jpg`), cropped);
    const out = await renderCardImage({ data: c.data, artKey: c.key, year }, io);
    if (out.degraded) degraded++;
    writeFileSync(path.join(outDir, `${c.key}.jpg`), out.jpeg);
    console.log(`rendered ${c.key}${out.degraded ? " (fallback fonts)" : ""}`);
  }
  if (degraded) {
    console.log(`${degraded} card(s) used the fallback fonts`);
    process.exit(2);
  }
}

if (process.argv[1]?.endsWith("render.ts")) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
