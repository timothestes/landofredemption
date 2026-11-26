// Saves the Beginnings teaching cards into the Forge as a set, so they can be edited in the
// Studio from then on. Run once to create the set; safe to run again, because a card whose
// title is already in the set is left exactly as it is (the Forge copy is the one that counts
// once it exists). WRITES TO THE LIVE DATABASE AND THE PRIVATE FORGE BLOB STORE with --apply;
// without it, it only prints what it would do.
//
//   npx tsx --env-file=.env.local --tsconfig scripts/learn/tsconfig.json \
//       scripts/learn/beginnings/seed.ts --owner-id <auth user id> --scans /abs/scans \
//       [--only key,key] [--apply]
//
// --owner-id is the Forge member who will own the set and its cards (creator and set elder).
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { put } from "@vercel/blob";
import { cropArt, fullArt } from "./artCrop";
import { readScan, type BeginningsCard } from "./render";

const SET_NAME = "Beginnings";
const SET_SLUG = "beginnings";
const SET_NOTES =
  "Teaching cards for the Learn to Play lesson (/learn). Art is cut from the 1995 original set " +
  "and enlarged, so it is soft at full size; replace a card's art here whenever a better scan " +
  "turns up. Not for release into the card catalog.";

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
  const ownerId = arg("owner-id");
  const scanDir = arg("scans");
  // --only key,key limits the run to those cards. Use it once the set is being edited in the
  // Forge: a card renamed or removed there no longer matches its title here, and a run
  // without --only would add it back.
  const only = arg("only", "").split(",").map((s) => s.trim()).filter(Boolean);
  const all: BeginningsCard[] = JSON.parse(readFileSync(path.join(__dirname, "cards.json"), "utf8"));
  const cards = only.length ? all.filter((c) => only.includes(c.key)) : all;
  const missing = only.filter((k) => !all.some((c) => c.key === k));
  if (missing.length) throw new Error(`no such card key in cards.json: ${missing.join(", ")}`);

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const blobAuth = process.env.FORGE_BLOB_READ_WRITE_TOKEN
    ? { token: process.env.FORGE_BLOB_READ_WRITE_TOKEN }
    : { storeId: process.env.FORGE_BLOB_STORE_ID! };

  const { data: member } = await supabase
    .from("playtest_members").select("role, display_name").eq("user_id", ownerId).maybeSingle();
  if (!member) throw new Error(`${ownerId} is not a Forge member`);
  console.log(`owner: ${member.display_name} (${member.role})`);

  let { data: set } = await supabase.from("forge_sets").select("id, name").eq("slug", SET_SLUG).maybeSingle();
  if (set && set.name !== SET_NAME) throw new Error(`slug ${SET_SLUG} belongs to another set: ${set.name}`);
  if (!set) {
    console.log(`set: would create "${SET_NAME}" (private)`);
    if (apply) {
      const created = await supabase
        .from("forge_sets")
        .insert({ name: SET_NAME, slug: SET_SLUG, created_by: ownerId, is_private: true, notes: SET_NOTES })
        .select("id, name").single();
      if (created.error) throw created.error;
      set = created.data;
      const elder = await supabase.from("forge_set_elders").insert({ set_id: set.id, user_id: ownerId });
      if (elder.error) throw elder.error;
      console.log(`set: created ${set.id}`);
    }
  } else {
    console.log(`set: exists ${set.id}`);
  }

  const existing = new Set<string>();
  if (set) {
    const { data: rows, error } = await supabase.from("forge_cards").select("title").eq("set_id", set.id);
    if (error) throw error;
    for (const r of rows ?? []) if (r.title) existing.add(r.title);
  }

  let added = 0;
  for (const c of cards) {
    const title = c.data.name ?? c.key;
    if (existing.has(title)) { console.log(`keep  ${title}`); continue; }
    if (!apply || !set) { console.log(`would add ${title}`); continue; }
    const art = await cropArt(await readScan(scanDir, c.source.imgFile), c.source.crop, c.source.keyline !== false);
    // Stored as it is, not through the Forge's upload normalizer: that trims white margins,
    // and a crop with a pale corner would lose an edge.
    const blob = await put(`forge-art/${randomUUID()}`, art, {
      access: "private", addRandomSuffix: false, contentType: "image/jpeg", ...blobAuth,
    });
    const inserted = await supabase.from("forge_cards").insert({
      owner_id: ownerId,
      creator_id: ownerId,
      title,
      set_id: set.id,
      status: "draft",
      working_snapshot: c.data,
      working_art_key: blob.pathname,
      working_art_original_key: blob.pathname,
    });
    if (inserted.error) throw inserted.error;
    added++;
    console.log(`added ${title}`);
  }
  // Second pass: give each card the whole picture as an image to crop from, so the Studio's
  // crop tool has something to work on. Only for a card that has no images listed yet and
  // whose artwork is still the one this script made (its crop and its source are the same
  // file); a card someone has already re-cropped or given new art is left alone.
  let sources = 0;
  if (set) {
    const { data: rows, error } = await supabase
      .from("forge_cards")
      .select("id, title, working_art_key, working_art_original_key")
      .eq("set_id", set.id);
    if (error) throw error;
    const { data: listed, error: listErr } = await supabase
      .from("forge_card_art_candidates")
      .select("card_id")
      .in("card_id", (rows ?? []).map((r) => r.id));
    if (listErr) throw listErr;
    const hasImages = new Set((listed ?? []).map((r) => r.card_id));
    const byTitle = new Map(cards.map((c) => [c.data.name ?? c.key, c]));
    for (const row of rows ?? []) {
      const c = byTitle.get(row.title ?? "");
      if (!c || hasImages.has(row.id) || !row.working_art_key || row.working_art_key !== row.working_art_original_key) continue;
      if (!apply) { console.log(`would add crop source for ${row.title}`); continue; }
      const whole = await fullArt(await readScan(scanDir, c.source.imgFile), c.source.whole, c.source.keyline !== false);
      const blob = await put(`forge-art/${randomUUID()}`, whole, {
        access: "private", addRandomSuffix: false, contentType: "image/jpeg", ...blobAuth,
      });
      const base = process.env.NEXT_PUBLIC_BLOB_BASE_URL;
      const candidate = await supabase.from("forge_card_art_candidates").insert({
        card_id: row.id,
        key: blob.pathname,
        source_url: base ? `${base}/card-images/${encodeURIComponent(c.source.imgFile)}.jpg` : null,
      });
      if (candidate.error) throw candidate.error;
      // Guarded on the key we read, so an edit made in the Studio meanwhile is not overwritten.
      const pointed = await supabase
        .from("forge_cards")
        .update({ working_art_original_key: blob.pathname })
        .eq("id", row.id)
        .eq("working_art_original_key", row.working_art_original_key);
      if (pointed.error) throw pointed.error;
      sources++;
      console.log(`crop source added for ${row.title}`);
    }
  }
  console.log(apply ? `done: ${added} card(s) added, ${sources} crop source(s) added` : "dry run: nothing written (pass --apply)");
}

main().catch((e) => { console.error(e); process.exit(1); });
