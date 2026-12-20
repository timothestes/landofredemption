"use server";

// Spoil cards straight from a Forge set: copy each card's finished image from the private
// Forge store into the public spoiler-images/ folder and add a spoilers row for it.
// Needs the Spoilers admin permission AND elder rights on the set (is_forge_set_elder:
// a superadmin, a listed elder of a private set, or any elder on a non-private set). A
// playtester grant on a set isn't enough: spoiling publishes its cards. Every read runs
// under the caller's own RLS on top of that.

import { put, del } from "@vercel/blob";
import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/utils/adminUtils";
import { requireElder } from "@/app/forge/lib/auth";
import { readForgeArt } from "@/app/forge/lib/art";
import { fetchAllRows } from "@/utils/supabase/fetchAllRows";
import { printedNumberOrder, spoilerCardName } from "./forgeSpoilerName";

export interface ForgeSpoilerSet {
  id: string;
  name: string;
  /** Name the spoilers page should group under: the official set name once released. */
  spoilerSetName: string;
  /** Cards with a finished image. */
  cardCount: number;
}

export interface ForgeSpoilerCard {
  forgeCardId: string;
  name: string;
  number: string | null;
  spoiled: boolean;
  /** The Forge image proxy URL for the same image the spoil will copy. */
  thumbUrl: string;
}

export interface SpoilResult {
  forgeCardId: string;
  ok: boolean;
  skipped?: boolean;
  error?: string;
}

const MAX_BATCH = 20;
const CHUNK = 100;
const NO_ACCESS = "Spoiling from the Forge needs the Spoilers permission and Forge elder access.";
const NOT_SET_ELDER = "Forge set not found, or you aren't one of its elders.";

type Ctx = NonNullable<Awaited<ReturnType<typeof requireElder>>>;
type Supabase = Ctx["supabase"];

async function gate(): Promise<Ctx | null> {
  try {
    await requirePermission("manage_spoilers");
  } catch {
    return null;
  }
  return requireElder();
}

function chunks<T>(items: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK) out.push(items.slice(i, i + CHUNK));
  return out;
}

type CardRow = {
  id: string;
  title: string | null;
  working_finished_key: string | null;
  working_number: string | null;
  approved_version_id: string | null;
  published_version_id: string | null;
};

const CARD_COLS =
  "id, title, working_finished_key, working_number:working_snapshot->>number, approved_version_id, published_version_id";

type Resolved = {
  forgeCardId: string;
  name: string;
  number: string | null;
  /** Private blob key of the image to spoil. */
  imageKey: string;
  /** The image is the released version's, not the working draft's. */
  fromRelease: boolean;
};

/**
 * Name, printed number and image for each card. The image is the released version's
 * finished image (what playtesters see), else the working one; a card with neither is
 * left out. The number is the catalog release's, else the version's, else the draft's.
 */
async function resolveCards(
  supabase: Supabase,
  set: { id: string; name: string; slug: string | null },
  cards: CardRow[],
): Promise<Resolved[]> {
  const versionIds = cards
    .map((c) => c.approved_version_id ?? c.published_version_id)
    .filter((id): id is string => !!id);
  const cardIds = cards.map((c) => c.id);

  const [versionRows, releaseCardRows, { data: releases }] = await Promise.all([
    Promise.all(
      chunks(versionIds).map((ids) =>
        supabase.from("card_versions").select("id, finished_key, number:data->>number").in("id", ids),
      ),
    ),
    Promise.all(
      chunks(cardIds).map((ids) =>
        supabase
          .from("forge_public_release_cards")
          .select("card_id, number, forge_public_releases(created_at)")
          .in("card_id", ids),
      ),
    ),
    supabase.from("forge_public_releases").select("set_code").eq("set_id", set.id),
  ]);

  const versions = new Map<string, { finished_key: string | null; number: string | null }>();
  for (const { data } of versionRows) for (const v of data ?? []) versions.set(v.id, v as any);

  // A card released in two waves keeps the later wave's number.
  const releaseNumber = new Map<string, { number: string; at: string }>();
  for (const { data } of releaseCardRows) {
    for (const r of (data ?? []) as any[]) {
      const number = (r.number ?? "").trim();
      if (!number) continue;
      const at = r.forge_public_releases?.created_at ?? "";
      const prev = releaseNumber.get(r.card_id);
      if (!prev || at > prev.at) releaseNumber.set(r.card_id, { number, at });
    }
  }

  const setCodes = [set.name, set.slug ?? "", ...(releases ?? []).map((r: any) => r.set_code ?? "")];

  const out: Resolved[] = [];
  for (const c of cards) {
    const version = versions.get(c.approved_version_id ?? c.published_version_id ?? "");
    const imageKey = version?.finished_key ?? c.working_finished_key;
    if (!imageKey) continue;
    const number =
      releaseNumber.get(c.id)?.number || version?.number?.trim() || c.working_number?.trim() || null;
    out.push({
      forgeCardId: c.id,
      name: spoilerCardName(c.title ?? "", setCodes),
      number,
      imageKey,
      fromRelease: !!version?.finished_key,
    });
  }
  return out;
}

async function spoiledIds(supabase: Supabase, forgeCardIds: string[]): Promise<Set<string>> {
  const pages = await Promise.all(
    chunks(forgeCardIds).map((ids) => supabase.from("spoilers").select("forge_card_id").in("forge_card_id", ids)),
  );
  return new Set(pages.flatMap(({ data }) => (data ?? []).map((r: any) => r.forge_card_id as string)));
}

/** Elder of this set (or Forge superadmin). Spoiling publishes a set's cards, so seeing a
 *  set as a playtester isn't enough. */
async function isSetElder(supabase: Supabase, setId: string): Promise<boolean> {
  const { data } = await supabase.rpc("is_forge_set_elder", { p_set_id: setId });
  return data === true;
}

/** The set, or null when the caller can't see it or isn't one of its elders. */
async function loadSet(supabase: Supabase, setId: string) {
  const [{ data }, elder] = await Promise.all([
    supabase.from("forge_sets").select("id, name, slug").eq("id", setId).maybeSingle(),
    isSetElder(supabase, setId),
  ]);
  if (!elder) return null;
  return data as { id: string; name: string; slug: string | null } | null;
}

export async function loadForgeSpoilerSetsAction(): Promise<{ sets: ForgeSpoilerSet[]; error?: string }> {
  const ctx = await gate();
  if (!ctx) return { sets: [], error: NO_ACCESS };
  const { supabase } = ctx;

  const [{ data: sets }, cards, { data: releases }] = await Promise.all([
    supabase.from("forge_sets").select("id, name").order("name"),
    fetchAllRows<{ set_id: string }>((from, to) =>
      supabase
        .from("forge_cards")
        .select("set_id")
        .neq("status", "archived")
        .not("set_id", "is", null)
        .not("working_finished_key", "is", null)
        .order("id")
        .range(from, to),
    ),
    supabase.from("forge_public_releases").select("set_id, official_set, created_at").order("created_at"),
  ]);

  const counts = new Map<string, number>();
  for (const c of cards) counts.set(c.set_id, (counts.get(c.set_id) ?? 0) + 1);
  const officialName = new Map<string, string>();
  for (const r of (releases ?? []) as any[]) if (r.official_set) officialName.set(r.set_id, r.official_set);

  const withImages = (sets ?? []).filter((s: any) => (counts.get(s.id) ?? 0) > 0);
  const elderOf = await Promise.all(withImages.map((s: any) => isSetElder(supabase, s.id)));

  return {
    sets: withImages
      .filter((_: any, i: number) => elderOf[i])
      .map((s: any) => ({
        id: s.id,
        name: s.name,
        spoilerSetName: officialName.get(s.id) ?? s.name,
        cardCount: counts.get(s.id) ?? 0,
      })),
  };
}

export async function loadForgeSpoilerCardsAction(
  setId: string,
): Promise<{ cards: ForgeSpoilerCard[]; error?: string }> {
  const ctx = await gate();
  if (!ctx) return { cards: [], error: NO_ACCESS };
  const { supabase } = ctx;

  const set = await loadSet(supabase, setId);
  if (!set) return { cards: [], error: NOT_SET_ELDER };

  const cards = await fetchAllRows<CardRow>((from, to) =>
    supabase
      .from("forge_cards")
      .select(CARD_COLS)
      .eq("set_id", setId)
      .neq("status", "archived")
      .order("id")
      .range(from, to),
  );
  const resolved = await resolveCards(supabase, set, cards);
  const spoiled = await spoiledIds(supabase, resolved.map((r) => r.forgeCardId));

  const sorted = resolved.sort((a, b) => {
    const na = printedNumberOrder(a.number) ?? Infinity;
    const nb = printedNumberOrder(b.number) ?? Infinity;
    return na !== nb ? na - nb : a.name.localeCompare(b.name);
  });

  return {
    cards: sorted.map((r) => ({
      forgeCardId: r.forgeCardId,
      name: r.name,
      number: r.number,
      spoiled: spoiled.has(r.forgeCardId),
      thumbUrl: `/forge/api/art/${r.forgeCardId}?kind=finished${r.fromRelease ? "&v=approved" : ""}`,
    })),
  };
}

function fileSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 60) || "card"
  );
}

/** Spoil up to MAX_BATCH cards; the client sends a big set in batches to show progress. */
export async function spoilForgeCardsAction(input: {
  setId: string;
  forgeCardIds: string[];
  setName: string;
  spoilDate: string;
}): Promise<{ results: SpoilResult[]; error?: string }> {
  const setName = input.setName.trim();
  if (!setName) return { results: [], error: "Set name is required" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.spoilDate)) return { results: [], error: "Pick a spoil date" };
  if (input.forgeCardIds.length === 0) return { results: [] };
  if (input.forgeCardIds.length > MAX_BATCH) return { results: [], error: `At most ${MAX_BATCH} cards at a time` };

  const ctx = await gate();
  if (!ctx) return { results: [], error: NO_ACCESS };
  const { supabase, user } = ctx;

  const set = await loadSet(supabase, input.setId);
  if (!set) return { results: [], error: NOT_SET_ELDER };

  const { data: cards } = await supabase
    .from("forge_cards")
    .select(CARD_COLS)
    .eq("set_id", input.setId)
    .neq("status", "archived")
    .in("id", input.forgeCardIds);
  const resolved = new Map(
    (await resolveCards(supabase, set, (cards ?? []) as CardRow[])).map((r) => [r.forgeCardId, r]),
  );
  const already = await spoiledIds(supabase, input.forgeCardIds);
  const token = process.env.BLOB_READ_WRITE_TOKEN!;

  const results = await Promise.all(
    input.forgeCardIds.map(async (forgeCardId): Promise<SpoilResult> => {
      if (already.has(forgeCardId)) return { forgeCardId, ok: true, skipped: true };
      const card = resolved.get(forgeCardId);
      if (!card) return { forgeCardId, ok: false, error: "Not in this set, or no finished image" };

      let uploadedUrl: string | null = null;
      try {
        const blob = await readForgeArt(card.imageKey);
        if (!blob || blob.statusCode !== 200) throw new Error("Finished image unreadable");
        const data = Buffer.from(await new Response(blob.stream).arrayBuffer());
        const meta = await sharp(data).metadata();
        const contentType = blob.blob.contentType || "image/jpeg";
        const ext = contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";

        const stored = await put(
          `spoiler-images/forge_${fileSlug(card.name)}_${forgeCardId.slice(0, 8)}_${Date.now()}.${ext}`,
          data,
          { access: "public", addRandomSuffix: false, token, contentType },
        );
        uploadedUrl = stored.url;

        const { error } = await supabase.from("spoilers").insert({
          card_name: card.name,
          set_name: setName,
          set_number: card.number,
          image_url: stored.url,
          image_width: meta.width ?? null,
          image_height: meta.height ?? null,
          spoil_date: input.spoilDate,
          visible: true,
          sort_order: printedNumberOrder(card.number),
          forge_card_id: forgeCardId,
          created_by: user.id,
        });
        if (error) {
          // 23505: another tab spoiled this card a moment ago.
          if (error.code === "23505") {
            await del(stored.url, { token }).catch(() => {});
            return { forgeCardId, ok: true, skipped: true };
          }
          throw new Error(error.message);
        }
        return { forgeCardId, ok: true };
      } catch (e) {
        if (uploadedUrl) await del(uploadedUrl, { token }).catch(() => {});
        return { forgeCardId, ok: false, error: e instanceof Error ? e.message : "Spoil failed" };
      }
    }),
  );

  if (results.some((r) => r.ok && !r.skipped)) {
    revalidatePath("/admin/spoilers");
    revalidatePath("/spoilers");
  }
  return { results };
}
