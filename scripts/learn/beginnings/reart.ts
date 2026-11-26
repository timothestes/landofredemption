// Cuts the art again for Beginnings cards already in the Forge, after a fix to the cropping
// (artCrop.ts) or to a card's crop in cards.json. It replaces both the card's artwork and the
// whole picture it crops from. Only a card nobody has touched since seed.ts made it is
// changed (its updated_at still equals its created_at, and it lists exactly the one image
// seed.ts gave it); anything edited in the Studio is reported and left alone. WRITES TO THE
// LIVE DATABASE AND THE PRIVATE FORGE BLOB STORE with --apply.
//
//   npx tsx --env-file=.env.local --tsconfig scripts/learn/tsconfig.json \
//       scripts/learn/beginnings/reart.ts --scans /abs/scans [--only "Abishai,Asahel"] [--apply]
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { del, put } from "@vercel/blob";
import { cropArt, fullArt } from "./artCrop";
import { readScan, type BeginningsCard } from "./render";

function arg(name: string, def?: string): string {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0 || i + 1 >= process.argv.length) {
    if (def !== undefined) return def;
    throw new Error(`missing --${name}`);
  }
  return process.argv[i + 1];
}

async function main() {
  const apply = process.argv.includes("--apply");
  const scanDir = arg("scans");
  const only = arg("only", "").split(",").map((s) => s.trim()).filter(Boolean);
  const cards: BeginningsCard[] = JSON.parse(readFileSync(path.join(__dirname, "cards.json"), "utf8"));
  const byTitle = new Map(cards.map((c) => [c.data.name ?? c.key, c]));

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const blobAuth = process.env.FORGE_BLOB_READ_WRITE_TOKEN
    ? { token: process.env.FORGE_BLOB_READ_WRITE_TOKEN }
    : { storeId: process.env.FORGE_BLOB_STORE_ID! };
  const upload = async (bytes: Buffer) =>
    (await put(`forge-art/${randomUUID()}`, bytes, {
      access: "private", addRandomSuffix: false, contentType: "image/jpeg", ...blobAuth,
    })).pathname;

  const { data: set } = await supabase.from("forge_sets").select("id").eq("slug", "beginnings").maybeSingle();
  if (!set) throw new Error("no Beginnings set");
  const { data: rows, error } = await supabase
    .from("forge_cards")
    .select("id, title, created_at, updated_at, working_art_key, working_art_original_key")
    .eq("set_id", set.id);
  if (error) throw error;

  let changed = 0, skipped = 0;
  for (const row of rows ?? []) {
    const c = byTitle.get(row.title ?? "");
    if (!c || (only.length && !only.includes(row.title ?? ""))) continue;
    const { data: images, error: imgErr } = await supabase
      .from("forge_card_art_candidates").select("id, key").eq("card_id", row.id);
    if (imgErr) throw imgErr;
    const untouched = row.updated_at === row.created_at
      && images?.length === 1 && images[0].key === row.working_art_original_key;
    if (!untouched) { console.log(`edited in the Studio, left alone: ${row.title}`); skipped++; continue; }
    if (!apply) { console.log(`would re-cut ${row.title}`); continue; }

    const scan = await readScan(scanDir, c.source.imgFile);
    const keyline = c.source.keyline !== false;
    const artKey = await upload(await cropArt(scan, c.source.crop, keyline));
    const wholeKey = await upload(await fullArt(scan, c.source.whole, keyline));
    const image = await supabase
      .from("forge_card_art_candidates").update({ key: wholeKey }).eq("id", images[0].id).eq("key", images[0].key);
    if (image.error) throw image.error;
    // Guarded on the keys we read, so a change made in the Studio meanwhile is not overwritten.
    const card = await supabase
      .from("forge_cards")
      .update({ working_art_key: artKey, working_art_original_key: wholeKey })
      .eq("id", row.id)
      .eq("working_art_key", row.working_art_key)
      .eq("working_art_original_key", row.working_art_original_key)
      .select("id");
    if (card.error) throw card.error;
    if (!card.data?.length) throw new Error(`${row.title} changed while this ran; its image list now points at the new picture, check it in the Studio`);
    await del([row.working_art_key, row.working_art_original_key].filter(Boolean) as string[], blobAuth);
    changed++;
    console.log(`re-cut ${row.title}`);
  }
  console.log(apply ? `done: ${changed} re-cut, ${skipped} left alone` : `dry run: nothing written (pass --apply); ${skipped} would be left alone`);
}

main().catch((e) => { console.error(e); process.exit(1); });
