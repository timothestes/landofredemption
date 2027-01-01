// Fails if a Beginnings card's name is one the table treats specially: a name with right-click
// abilities registered, or a name that is also a catalog printing (so a real card and a
// teaching card could be confused wherever something keys on the name alone).
//
//   npx tsx --tsconfig scripts/learn/tsconfig.json scripts/learn/beginnings/check-names.ts
import { readFileSync } from "node:fs";
import path from "node:path";
import { getAbilitiesForCard } from "@/lib/cards/cardAbilities";
import { CARDS } from "@/lib/cards/lookup";
import { LESSON_ABILITY_CARDS, PRINTED_NAMESAKES } from "@/app/learn/lessons/lessonAbilityCards";
import type { BeginningsCard } from "./render";

const cards: BeginningsCard[] = JSON.parse(readFileSync(path.join(__dirname, "cards.json"), "utf8"));
const catalog = new Set(CARDS.map((c) => c.name));
let bad = 0;
// Names on the command line are checked instead of the list, for trying a name before adding
// the card. `catalog-name` alone is fine; only ABILITIES fails.
const asked = process.argv.slice(2);
for (const name of asked.length ? asked : cards.map((c) => c.data.name ?? "")) {
  // A card a lesson has the learner use from its menu has its own entry.
  // One that shares its name with a printed card keeps that card's ability out of its menu.
  const abilities = LESSON_ABILITY_CARDS.includes(name) || PRINTED_NAMESAKES.includes(name) ? 0 : getAbilitiesForCard(name).length;
  const inCatalog = catalog.has(name);
  if (abilities) bad++;
  console.log(`${abilities ? "ABILITIES" : "ok       "} ${inCatalog ? "catalog-name" : "            "} ${name}`);
}
process.exit(bad ? 1 : 0);
