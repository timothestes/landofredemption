#!/usr/bin/env node
/**
 * Builds the set pictures in public/sets/ for the /sets page from the images
 * Your Turn Games uses on its "Complete Set" and pack products. Run it again
 * (needs ImageMagick's `magick`) after adding a line here for a new set, then
 * point the set's `picture` in lib/cards/sets.ts at the file.
 *
 *   node scripts/build-set-pictures.mjs
 *
 * Kinds:
 * - mask:  a black-and-white set symbol, saved as black with its darkness as
 *          the alpha channel. The page paints it with the theme's text colour
 *          through CSS mask-image, so it reads in both themes.
 * - silhouette: like mask, but the shape is the source's own transparency.
 *          For a symbol drawn white-on-transparent (End of Times' hands),
 *          whose ink alone would be thin, broken outlines.
 * - color: a coloured symbol; the white around it is made see-through.
 * - cutout: a coloured symbol with no white of its own; every white pixel goes.
 * - photo: a pack or box photo, trimmed of white margins.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CDN = "https://cdn.shopify.com/s/files/1/1714/8579";
const OUT = new URL("../public/sets/", import.meta.url).pathname;

/** [output file, kind, source path under the YTG CDN] */
const PICTURES = [
  ["end-of-times.png", "silhouette", "files/End-of-Times-icon_67f909af-2301-4878-912d-5186d64eb329.png"],
  ["israels-rebellion.png", "mask", "files/IR_Logo_d682cecd-13c1-4906-aca3-04de27d4369e.png"],
  ["fall-of-man.png", "mask", "products/FoM2.jpg"],
  ["revelation-of-john.png", "mask", "products/horse_1d1cebc3-c38d-4a1b-a7ed-ceca0e2d4a69.jpg"],
  ["cloud-of-witnesses.png", "mask", "products/Cloud_of_Witnesses.jpg"],
  ["persecuted-church.png", "mask", "products/axe_copy.jpg"],
  ["early-church.png", "mask", "products/TEC_f9644323-b054-4d70-a78b-6c957c4bf87f.jpg"],
  ["prophecies-of-christ.png", "mask", "products/PoC_Scroll_updated.jpg"],
  ["disciples.png", "mask", "products/Disciples.jpg"],
  ["thesaurus-ex-preteritus.png", "mask", "products/treasure.jpg"],
  ["rock-of-ages.png", "mask", "products/RoA_copy.jpg"],
  ["faith-of-our-fathers.png", "mask", "products/FooF_b0fdbf88-b46a-44b0-8796-b14419758acd.jpg"],
  ["priests.png", "mask", "products/priests.jpg"],
  ["angel-wars.png", "mask", "products/AW_0099c336-2ab8-4fb2-aacd-e6378b7485dd.jpg"],
  ["kings.png", "mask", "products/Kings2.jpg"],
  ["patriarchs.png", "mask", "products/Patriarchs2.jpg"],
  ["apostles.png", "mask", "products/Apostles.jpg"],
  ["warriors.png", "mask", "products/Warriors.jpg"],
  ["women.png", "mask", "products/W.jpg"],
  ["prophets.png", "mask", "products/Pr_21e9406a-8439-4cfd-9442-dd424722e280.jpg"],
  // YTG sells Main and Main Unlimited as one "Original (Limited/Unlimited)" set.
  ["original.png", "mask", "products/Or.jpg"],
  ["gospel-of-christ.png", "color", "products/image_b9c9ecf9-7b3d-4ccc-8cd6-7c88dda7f618.png"],
  ["lineage-of-christ.png", "color", "products/image_927d0366-6678-4858-b0c9-f5cf01a1dedc.png"],
  ["roots.png", "cutout", "files/Roots_Logo.png"],
  ["times-to-come.webp", "photo", "files/TtC.jpg"],
  ["israels-inheritance.webp", "photo", "files/IIPack.png"],
  ["k-l-starters.webp", "photo", "products/K_L_Starter_Deck_Image.jpg"],
  ["i-j-starters.webp", "photo", "products/image_775896e9-0b83-451a-a653-c1aba916ed3b.jpg"],
];

const work = mkdtempSync(join(tmpdir(), "set-pictures-"));

for (const [file, kind, path] of PICTURES) {
  const res = await fetch(`${CDN}/${path}?width=600`);
  if (!res.ok) throw new Error(`${file}: ${res.status} for ${path}`);
  const src = join(work, file.replace(/\.\w+$/, ".src"));
  writeFileSync(src, Buffer.from(await res.arrayBuffer()));

  // Everything starts flattened onto white, so a source with its own
  // transparency is handled the same as a JPEG.
  const flat = [src, "-background", "white", "-alpha", "remove", "-alpha", "off"];
  const out = join(OUT, file);
  const args = {
    mask: [...flat, "-colorspace", "gray", "-level", "8%,92%", "-negate", "-alpha", "copy",
      "-fill", "black", "-colorize", "100", "-trim", "+repage", "-resize", "256x256", out],
    silhouette: [src, "-alpha", "extract", "-threshold", "50%", "-alpha", "copy",
      "-fill", "black", "-colorize", "100", "-trim", "+repage", "-resize", "256x256", out],
    color: [...flat, "-bordercolor", "white", "-border", "1", "-fuzz", "8%", "-fill", "none",
      "-draw", "color 0,0 floodfill", "-shave", "1x1", "-trim", "+repage", "-resize", "256x256", out],
    cutout: [...flat, "-fuzz", "12%", "-transparent", "white", "-trim", "+repage", "-resize", "256x256", out],
    photo: [...flat, "-fuzz", "5%", "-trim", "+repage", "-resize", "240x320", "-quality", "82", out],
  }[kind];
  execFileSync("magick", args);
  console.log(`${kind.padEnd(5)} ${file}`);
}
