// Brings the lessons' cards out of the Forge set Beginnings (the ones named in
// app/learn/lessons/cardNames.ts, the one list for every lesson) and into the lessons: one image
// per card under public/learn/cards/, and the cards' data in app/learn/lessons/beginnings.generated.json.
// The Forge is where the cards are edited; run this after editing them there, and commit what
// it writes. It reads each card's working copy (what the Studio shows now), not a released
// version. READS the live database and the private Forge blob store; writes only local files.
//
//   npx tsx --env-file=.env.local --tsconfig scripts/learn/tsconfig.json \
//       scripts/learn/beginnings/pull.ts --fonts /abs/dir-with-SYMPHOBL.TTF-and-grail.ttf
//
// A card with a finished image uploaded in the Studio uses that image; any other card is
// drawn by the Forge renderer from its fields and art, as the Studio preview draws it.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import { get } from "@vercel/blob";
import { renderCardImage, type RenderIO } from "@/app/forge/lib/renderCard";
import { designCardToCatalogRow } from "@/app/forge/lib/catalogRow";
import type { DesignCard } from "@/app/forge/lib/designCard";
import { CARD_NAMES } from "@/app/learn/lessons/cardNames";
import { PINNED_PRINTINGS } from "@/app/learn/lessons/pinnedPrintings";

const SET_SLUG = "beginnings";
const IMAGE_DIR = path.join(process.cwd(), "public", "learn", "cards");
const DATA_FILE = path.join(process.cwd(), "app", "learn", "lessons", "beginnings.generated.json");
// The table shows a card at about 345 px wide and its zoom at about twice that.
const IMAGE = { w: 500, h: 700, quality: 84 };
const FONT_FILES = { title: "SYMPHOBL.TTF", stat: "grail.ttf" } as const;
// The set can hold two printings under one name, as the real game does. For such a name, the
// printings the lessons use, each pinned by its Forge card id and written under its own key.

function arg(name: string, def?: string): string {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0 || i + 1 >= process.argv.length) {
    if (def !== undefined) return def;
    throw new Error(`missing --${name}`);
  }
  return process.argv[i + 1];
}

/** `Lost Soul "Prisoner" [Isaiah 42:7]` -> `lost-soul-prisoner`; `Goliath's Spear` -> `goliaths-spear`. */
export function cardKey(title: string): string {
  return title
    .replace(/\s*\[[^\]]*\]\s*$/, "")
    .toLowerCase()
    .replace(/['’"]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function main() {
  const fontDir = arg("fonts");
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const blobAuth = process.env.FORGE_BLOB_READ_WRITE_TOKEN
    ? { token: process.env.FORGE_BLOB_READ_WRITE_TOKEN }
    : { storeId: process.env.FORGE_BLOB_STORE_ID! };
  const readBlob = async (key: string): Promise<Buffer | null> => {
    const blob = await get(key, { access: "private", ...blobAuth });
    if (!blob || blob.statusCode !== 200) return null;
    return Buffer.from(await new Response(blob.stream).arrayBuffer());
  };
  const io: RenderIO = {
    readPrivateFont: async (face) => {
      const file = path.join(fontDir, FONT_FILES[face]);
      return existsSync(file) ? readFileSync(file) : null;
    },
    readArt: readBlob,
  };

  const { data: set } = await supabase.from("forge_sets").select("id").eq("slug", SET_SLUG).maybeSingle();
  if (!set) throw new Error(`no Forge set with slug ${SET_SLUG}`);
  const { data: rows, error } = await supabase
    .from("forge_cards")
    .select("id, title, status, working_snapshot, working_art_key, working_finished_key")
    .eq("set_id", set.id)
    .neq("status", "archived");
  if (error) throw error;

  // Only the cards a lesson uses come out of the Forge; the rest of the set stays there.
  const wanted = new Set<string>(Object.values(CARD_NAMES));
  const pinnedTitles = new Set(PINNED_PRINTINGS.map((p) => p.title));
  for (const name of wanted) {
    const n = (rows ?? []).filter((r) => (r.title ?? "").trim() === name).length;
    if (n > 1 && !pinnedTitles.has(name)) {
      throw new Error(`${n} cards in the Beginnings set are called ${name}: pin the lessons' ones in app/learn/lessons/pinnedPrintings.ts`);
    }
  }
  const pinnedKey = new Map(PINNED_PRINTINGS.map((p) => [p.forgeId, p.key]));
  const lessonRows = (rows ?? []).filter((r) => {
    const title = (r.title ?? "").trim();
    return wanted.has(title) && (!pinnedTitles.has(title) || pinnedKey.has(r.id));
  });
  const found = new Set(lessonRows.map((r) => (r.title ?? "").trim()));
  const missing = [
    ...[...wanted].filter((name) => !found.has(name)),
    ...PINNED_PRINTINGS.filter((p) => !lessonRows.some((r) => r.id === p.forgeId)).map((p) => `${p.title} (${p.key})`),
  ];
  if (missing.length) {
    throw new Error(
      `not in the Beginnings set (renamed or archived?): ${missing.join("; ")}. ` +
        "Fix the names in app/learn/lessons/cardNames.ts, or the pins in app/learn/lessons/pinnedPrintings.ts",
    );
  }

  mkdirSync(IMAGE_DIR, { recursive: true });
  const year = new Date().getFullYear();
  const out: (ReturnType<typeof designCardToCatalogRow> & { key: string })[] = [];
  const keys = new Set<string>();
  let degraded = 0;
  for (const row of lessonRows) {
    const data = (row.working_snapshot ?? {}) as DesignCard;
    const title = (row.title ?? data.name ?? "").trim();
    const key = pinnedKey.get(row.id) ?? cardKey(title);
    if (!key) throw new Error("a card in the set has no name");
    if (keys.has(key)) throw new Error(`two cards share the file name ${key}: rename one of them`);
    keys.add(key);

    let full: Buffer;
    const finished = row.working_finished_key ? await readBlob(row.working_finished_key) : null;
    if (finished) {
      full = finished;
    } else {
      const rendered = await renderCardImage({ data, artKey: row.working_art_key ?? null, year }, io);
      if (rendered.degraded) degraded++;
      full = rendered.jpeg;
    }
    const jpeg = await sharp(full)
      .resize(IMAGE.w, IMAGE.h, { fit: "cover" })
      .jpeg({ quality: IMAGE.quality, mozjpeg: true })
      .toBuffer();
    writeFileSync(path.join(IMAGE_DIR, `${key}.jpg`), jpeg);
    out.push({
      key,
      ...designCardToCatalogRow(data, {
        name: title, set: "Lesson", officialSet: "Beginnings", imageFile: `/learn/cards/${key}.jpg`,
      }),
    });
    console.log(`${finished ? "finished image" : "rendered      "} ${key} (${Math.round(jpeg.length / 1024)} KB)`);
  }

  // An image whose card has left the set would otherwise stay in the repo for good.
  for (const file of readdirSync(IMAGE_DIR)) {
    if (file.endsWith(".jpg") && !keys.has(file.slice(0, -4))) {
      rmSync(path.join(IMAGE_DIR, file));
      console.log(`removed ${file}`);
    }
  }

  out.sort((a, b) => a.key.localeCompare(b.key));
  mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  writeFileSync(DATA_FILE, JSON.stringify(out, null, 2) + "\n");
  console.log(`${out.length} cards -> ${path.relative(process.cwd(), DATA_FILE)}`);
  if (degraded) {
    console.error(`${degraded} card(s) were drawn with the fallback fonts: check --fonts`);
    process.exit(2);
  }
}

if (process.argv[1]?.endsWith("pull.ts")) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
