/**
 * Same-card audit for a newly released set. Read-only.
 *
 * For every card in the set, asks the deck check itself (lookupSameCard +
 * buildCardGroups, against live duplicate_card_groups) whether a deck holding
 * it and an older printing of the same name would count them as one card, and
 * compares that with Deck Building Rules 2.0 ("Same Card"):
 *   - non-characters with the same name and icon: same card (automatic)
 *   - unique characters with the same name: same card
 *   - generic characters: same card only with the same art (artist as proxy)
 * Characters with a new name are listed with likely counterparts to confirm
 * against the rules team's duplicate list.
 *
 * Usage: npx tsx scripts/same-card-audit.ts <set code>      e.g. EoT, RR2
 */

import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { join } from "path";
import { CARDS } from "../lib/cards/lookup";
import { buildSameCardMap, lookupSameCard, type SameCardRow } from "../utils/deckcheck/sameCard";
import { buildCardGroups, sameNameKey, stripSetSuffix } from "../utils/deckcheck/cardGroups";
import type { ResolvedCard } from "../utils/deckcheck/types";

config({ path: join(__dirname, "..", ".env.local") });

const SET = process.argv[2];
if (!SET) {
  console.error("Usage: npx tsx scripts/same-card-audit.ts <set code>");
  process.exit(1);
}

type Row = SameCardRow & { duplicate_card_groups: { id: number; canonical_name: string; source: string } | null };

async function fetchRows(): Promise<Row[]> {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const rows: Row[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase
      .from("duplicate_card_group_members")
      .select("card_name, ordir_sets, duplicate_card_groups(id, canonical_name, source)")
      .order("id")
      .range(offset, offset + 999);
    if (error) throw error;
    rows.push(...(data as unknown as Row[]));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

const isCharacter = (type: string) => /hero|evil character/i.test(type) && !/token/i.test(type);
const isGeneric = (identifier: string) => /\bgeneric\b/i.test(identifier ?? "");
const knownArtist = (artist: string) => !!artist && !/unknown/i.test(artist);
/** "Antipas, the Witness" → ["antipas", "the witness"]; "First Seal, Conquer" → [..., "conquer"] */
const segments = (name: string) =>
  stripSetSuffix(name)
    .toLowerCase()
    .split(/,|\s\/\s|\(|\)/)
    .map((s) => s.trim())
    .filter(Boolean);

async function main() {
  const rows = await fetchRows();
  const map = buildSameCardMap(rows);
  const sourceOf = new Map<number, string>();
  for (const r of rows) if (r.duplicate_card_groups) sourceOf.set(r.duplicate_card_groups.id, r.duplicate_card_groups.source);

  const resolve = (c: any): ResolvedCard => {
    const groups = lookupSameCard(c.name, map);
    return {
      name: c.name, set: c.set, quantity: 1, isReserve: false, type: c.type, brigade: c.brigade,
      strength: c.strength, toughness: c.toughness, class: c.class, identifier: c.identifier,
      specialAbility: c.specialAbility || "x", alignment: c.alignment, reference: c.reference,
      imgFile: c.imgFile, legality: c.legality, officialSet: c.officialSet,
      ...(groups.length ? { duplicateGroupId: groups[0].groupId, canonicalName: groups[0].canonicalName, duplicateGroups: groups } : {}),
    };
  };
  const together = (a: ResolvedCard, b: ResolvedCard) =>
    buildCardGroups([a, b]).some((g) => g.cards.length === 2);
  const groupLabel = (r: ResolvedCard) =>
    r.duplicateGroups?.length
      ? r.duplicateGroups.map((g) => `#${g.groupId} "${g.canonicalName}" (${sourceOf.get(g.groupId)})`).join(", ")
      : "no group";

  const all = CARDS as any[];
  const inSet = all.filter((c) => c.set === SET);
  // Every other printing, this set's included (e.g. two brigade versions).
  const others = all.filter((c) => c.name && !/token/i.test(c.type));
  const seenPairs = new Set<string>();
  if (inSet.length === 0) {
    console.error(`No catalog cards with set "${SET}".`);
    process.exit(1);
  }

  const join: string[] = [];
  const split: string[] = [];
  const checkArt: string[] = [];
  const newNames: string[] = [];
  const noMatch: string[] = [];
  let autoNonCharacter = 0;
  let okCharacter = 0;

  for (const c of inSet) {
    if (/lost soul|token/i.test(c.type)) continue;
    const card = resolve(c);
    const base = stripSetSuffix(c.name).toLowerCase();
    const key = sameNameKey(c.name);
    const sameName = others.filter((o) => {
      if (o.name === c.name) return false;
      const pair = [c.name, o.name].sort().join("\u0000");
      const match = isCharacter(c.type)
        ? stripSetSuffix(o.name).toLowerCase() === base && isCharacter(o.type)
        : sameNameKey(o.name) === key;
      if (!match || seenPairs.has(pair)) return false;
      seenPairs.add(pair);
      return true;
    });
    const hadPairs = others.some((o) => o.name !== c.name && isCharacter(c.type) && isCharacter(o.type) && stripSetSuffix(o.name).toLowerCase() === base);

    if (!isCharacter(c.type)) {
      if (sameName.some((o) => together(card, resolve(o)))) autoNonCharacter++;
      continue;
    }

    if (sameName.length === 0 && !hadPairs) {
      // New name: look for other characters sharing its leading name.
      const lead = segments(c.name)[0];
      const candidates = others
        .filter((o) => o.name !== c.name && isCharacter(o.type) && segments(o.name).includes(lead))
        .map(resolve);
      const unjoined = candidates.filter((o) => !together(card, o));
      if (candidates.length > 0 && unjoined.length === 0) { okCharacter++; continue; }
      if (unjoined.length === 0) {
        noMatch.push(card.duplicateGroups?.length ? `${c.name} (${groupLabel(card)})` : c.name);
        continue;
      }
      newNames.push(
        `  ${c.name}  [${c.type}]  → ${groupLabel(card)}\n` +
          unjoined.slice(0, 8).map((o) => `      ? ${o.name} [${o.set}] → ${groupLabel(o)}`).join("\n")
      );
      continue;
    }

    const generic = isGeneric(c.identifier);
    let flagged = false;
    for (const o of sameName) {
      const other = resolve(o);
      const isTogether = together(card, other);
      if (!generic) {
        if (!isTogether) {
          join.push(`  ${c.name} + ${o.name} [${o.set}]  (unique character, same name)\n      ${c.name} → ${groupLabel(card)}\n      ${o.name} → ${groupLabel(other)}`);
          flagged = true;
        }
        continue;
      }
      if (!knownArtist(c.artist) || !knownArtist(o.artist)) {
        checkArt.push(`  ${c.name} (${c.artist || "?"}) vs ${o.name} [${o.set}] (${o.artist || "?"}): now ${isTogether ? "ONE card" : "different cards"}`);
        flagged = true;
        continue;
      }
      const sameArt = c.artist === o.artist;
      if (sameArt && !isTogether) {
        join.push(`  ${c.name} + ${o.name} [${o.set}]  (generic, same artist ${c.artist}: likely same art, check the images)\n      ${c.name} → ${groupLabel(card)}\n      ${o.name} → ${groupLabel(other)}`);
        flagged = true;
      } else if (!sameArt && isTogether) {
        split.push(`  ${c.name} (${c.artist}) vs ${o.name} [${o.set}] (${o.artist})  (generic, new art: a different card)\n      ${c.name} → ${groupLabel(card)}`);
        flagged = true;
      }
    }
    if (!flagged) okCharacter++;
  }

  const section = (title: string, how: string, items: string[]) => {
    console.log(`\n## ${title} (${items.length})`);
    if (items.length) console.log(`${how}\n${items.join("\n")}`);
  };
  console.log(`# Same-card audit: ${SET} (${inSet.length} cards)`);
  console.log(`Non-characters joined to an older printing by name: ${autoNonCharacter} (automatic)`);
  console.log(`Characters already right: ${okCharacter}`);
  section(
    "Should be one card, the deck check says two",
    "Add the new card to the older card's group (or make a group for both). ORDIR groups also need EXTRA_MEMBERS in scripts/sync-duplicate-cards.ts.",
    join
  );
  section(
    "Should be two cards, the deck check says one",
    "Give the new card a group of its own so its exact name wins (see migration 133).",
    split
  );
  section("Generic with an unknown artist: compare the images", "", checkArt);
  section(
    "New names that share a name with older characters: confirm against the rules team's duplicate list",
    "A card that stands for several others goes in one group per counterpart (see migration 135).",
    newNames
  );
  console.log(`\n## New names with no name match (${noMatch.length})`);
  console.log(
    "Check these against the rules team's duplicate list too: some duplicates share no name\n" +
      "(The First Creature ~ The Four Living Creatures, The Fire Speaker ~ The Two Witnesses).\n" +
      "Ones already in a group show it.\n  " +
      noMatch.join("\n  ")
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
