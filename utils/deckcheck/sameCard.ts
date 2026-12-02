import { createClient } from "@/utils/supabase/server";

export type SameCardEntry = { groupId: number; canonicalName: string };

/** A member row of duplicate_card_group_members joined with its group. */
export type SameCardRow = {
  card_name: string;
  ordir_sets?: string | null;
  duplicate_card_groups: { id: number; canonical_name: string } | null;
};

type IndexedEntry = SameCardEntry & { ordirSets: string };
/** Exact lowercase names, and comma-normalized variants (exact names win). */
export type SameCardMap = {
  exact: Map<string, IndexedEntry[]>;
  normalized: Map<string, IndexedEntry[]>;
};

let cachedGroups: SameCardMap | null = null;

const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 500;

async function fetchGroupsFromSupabase(): Promise<SameCardRow[]> {
  const supabase = await createClient();

  const PAGE = 1000;
  const allData: SameCardRow[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await supabase
      .from("duplicate_card_group_members")
      .select("group_id, card_name, ordir_sets, duplicate_card_groups(id, canonical_name)")
      .order("id")
      .range(offset, offset + PAGE - 1)
      .abortSignal(AbortSignal.timeout(10_000));

    if (error) {
      throw new Error(`Failed to fetch duplicate card groups: ${error.message}`);
    }
    if (!data || data.length === 0) break;
    allData.push(...(data as unknown as SameCardRow[]));
    if (data.length < PAGE) break;
    offset += PAGE;
  }

  return allData;
}

const normalizeCommas = (s: string) =>
  s.replace(/,\s*/g, " ").replace(/\s+/g, " ");

function addEntry(map: Map<string, IndexedEntry[]>, key: string, entry: IndexedEntry) {
  const list = map.get(key);
  if (!list) map.set(key, [entry]);
  else if (!list.some((e) => e.groupId === entry.groupId)) list.push(entry);
}

/**
 * Index member rows by lowercase card name (and a comma-normalized variant,
 * so "David the Psalmist" matches "David, the Psalmist"). A name can belong to
 * several groups.
 */
export function buildSameCardMap(rows: SameCardRow[]): SameCardMap {
  const map: SameCardMap = { exact: new Map(), normalized: new Map() };
  for (const row of rows) {
    const group = row.duplicate_card_groups;
    if (!group) continue;
    const entry: IndexedEntry = {
      groupId: group.id,
      canonicalName: group.canonical_name,
      ordirSets: (row.ordir_sets ?? "").trim(),
    };
    const name = row.card_name.toLowerCase();
    addEntry(map.exact, name, entry);
    const normalized = normalizeCommas(name);
    if (normalized !== name) addEntry(map.normalized, normalized, entry);
  }
  return map;
}

function find(map: SameCardMap, lowerName: string): IndexedEntry[] | undefined {
  const normalized = normalizeCommas(lowerName);
  return (
    map.exact.get(lowerName) ??
    map.exact.get(normalized) ??
    map.normalized.get(normalized)
  );
}

/**
 * Strip "(Set)" or "[Variant]" suffixes from a card name.
 * "Michael, Dragon Slayer (Roots)" -> "Michael, Dragon Slayer"
 * "Lost Soul "Hopper" [II Chronicles 28:13 - RR]" -> "Lost Soul "Hopper""
 */
function stripSetSuffix(name: string): string {
  let stripped = name.replace(/\s*\[[^\]]+\]\s*$/, "");
  const match = stripped.match(/\s+\(([A-Za-z0-9][A-Za-z0-9 .''\-]*)\)\s*$/);
  if (match && match[1].length <= 30) {
    stripped = stripped.slice(0, match.index).trim();
  }
  return stripped;
}

/**
 * Which of a name's groups apply.
 *
 * One card can stand for several duplicates: Job's Three Friends is in a group
 * with each of Bildad, Eliphaz and Zophar; The Four Living Creatures with each
 * Creature. Those rows agree on the ORDIR sets (or have none), and the card
 * belongs to every group, without the others joining each other.
 *
 * Two different people can also share a bare ORDIR name: "King Ahaziah" (Ki)
 * and "King Ahaziah" (PC) are two kings. Their rows list different sets, and
 * a name can't say which is meant, so one group is kept, as before.
 */
function applicable(entries: IndexedEntry[]): SameCardEntry[] {
  const sets = new Set(entries.map((e) => e.ordirSets).filter(Boolean));
  const chosen = sets.size <= 1 ? entries : [entries[entries.length - 1]];
  return chosen.map(({ groupId, canonicalName }) => ({ groupId, canonicalName }));
}

/**
 * Resolve a card name to its duplicate groups (case-insensitive). Tries the
 * exact name, then comma-normalized, then the name without its set suffix,
 * then a two-name card's first half. Returns [] if the card is in no group.
 */
export function lookupSameCard(cardName: string, map: SameCardMap): SameCardEntry[] {
  const lower = cardName.toLowerCase();
  const found = find(map, lower);
  if (found) return applicable(found);

  // Fallback: strip "(Set)" / "[Variant]" suffix and retry.
  // The card database stores names like "Michael, Dragon Slayer (Roots)" but
  // duplicate_card_group_members stores the bare "Michael, Dragon Slayer".
  const stripped = stripSetSuffix(cardName).toLowerCase();
  if (stripped !== lower) {
    const foundStripped = find(map, stripped);
    if (foundStripped) return applicable(foundStripped);
  }

  // A two-name card goes by its first half: "Thomas the Twin / Thomas the
  // Assured (GoC)" is "Thomas the Twin", which the ORDIR lists on its own.
  const firstHalf = stripped.split(" / ")[0].trim();
  if (firstHalf !== stripped) {
    const foundFirst = find(map, firstHalf);
    if (foundFirst) return applicable(foundFirst);
  }

  return [];
}

/**
 * Fetches all duplicate card group members and indexes them by card name.
 *
 * The result is cached at module level so repeated calls don't re-query.
 * Retries on transient network failures. Returns an empty map if all retries
 * fail so the deckcheck can still run (just without same-card validation).
 */
export async function getSameCardGroups(): Promise<SameCardMap> {
  if (cachedGroups) {
    return cachedGroups;
  }

  let allData: SameCardRow[] = [];

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      allData = await fetchGroupsFromSupabase();
      break;
    } catch (err) {
      if (attempt === MAX_RETRIES) {
        console.error("Failed to fetch duplicate card groups after retries:", err);
        return { exact: new Map(), normalized: new Map() };
      }
      await new Promise((r) => setTimeout(r, RETRY_DELAY_MS * (attempt + 1)));
    }
  }

  cachedGroups = buildSameCardMap(allData);
  return cachedGroups;
}

/** Resolves a card name to every duplicate group it belongs to. */
export async function resolveCardIdentity(cardName: string): Promise<SameCardEntry[]> {
  return lookupSameCard(cardName, await getSameCardGroups());
}
