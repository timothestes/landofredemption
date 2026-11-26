// Flags cropped art that still has a strip of card frame along an edge: the outermost band of
// pixels on the left, right or top is compared with the band just inside it, and a big jump in
// colour that runs most of the edge's length is a leftover border, not picture. Run it on the
// art/ folder render.ts writes. Exit code 1 if anything is flagged.
//
//   npx tsx --tsconfig scripts/learn/tsconfig.json scripts/learn/beginnings/check-edges.ts /abs/out/art
import { readdirSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const BAND = 5;        // px, at the stored art size (1200 wide)
const JUMP = 38;       // mean colour distance between the bands that counts as a step
const RUN = 0.75;      // share of the edge the step must run along

async function check(file: string): Promise<string[]> {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x: number, y: number) => {
    const i = (y * info.width + x) * info.channels;
    return [data[i], data[i + 1], data[i + 2]];
  };
  const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const mean = (pts: number[][]) => [0, 1, 2].map((c) => pts.reduce((s, p) => s + p[c], 0) / pts.length);
  const flagged: string[] = [];
  // The top left corner holds the old stat badge on purpose (the new icon box covers it), so
  // the left edge is read below it and the top edge to the right of it.
  const yFrom = Math.round(info.height * 0.25), xFrom = Math.round(info.width * 0.3);
  const edge = (name: string, len: number, from: number, outer: (i: number, d: number) => number[]) => {
    let steps = 0, n = 0;
    for (let i = from; i < len; i += 4) {
      const out = mean(Array.from({ length: BAND }, (_, d) => outer(i, d)));
      const inn = mean(Array.from({ length: BAND }, (_, d) => outer(i, d + BAND * 3)));
      if (dist(out, inn) >= JUMP) steps++;
      n++;
    }
    if (steps / n >= RUN) flagged.push(`${name} ${(steps / n).toFixed(2)}`);
  };
  edge("left", info.height, yFrom, (y, d) => px(d, y));
  edge("right", info.height, yFrom, (y, d) => px(info.width - 1 - d, y));
  edge("top", info.width, xFrom, (x, d) => px(x, d));
  return flagged;
}

async function main() {
  const dir = process.argv[2];
  if (!dir) throw new Error("usage: check-edges.ts <art dir>");
  let bad = 0;
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".jpg")).sort()) {
    const flagged = await check(path.join(dir, f));
    if (flagged.length) bad++;
    console.log(`${flagged.length ? "STRIP" : "ok   "} ${f} ${flagged.join(", ")}`);
  }
  process.exit(bad ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
