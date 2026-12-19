import { ResolvedCard, CardGroup } from "./types";

// ---------------------------------------------------------------------------
// Same name (REG, "Name (a Card/Card Type)")
// ---------------------------------------------------------------------------
// "Cards are considered to have the same name if adding, removing, or
// exchanging articles (a, an, the), prepositions (with, of, etc.) and
// punctuation (commas, apostrophes, etc.), or changing numbers between
// numerals and words (1 vs. one, etc.), or changing words between singular or
// plural, results in the names being identical."
//
// sameNameKey reduces a card name to a key that two names share exactly when
// that rule makes them the same name: "The Seventh Trumpet [EoT]" and
// "Seventh Trumpet", "7 Years of Famine [RR2]" and "Seven Years of Famine",
// "A Child is Born" and "The Child is Born (GoC)".

const ARTICLES = new Set(["a", "an", "the"]);

const PREPOSITIONS = new Set([
  "aboard", "about", "above", "across", "after", "against", "along", "amid",
  "among", "around", "as", "at", "before", "behind", "below", "beneath",
  "beside", "besides", "between", "beyond", "by", "despite", "during",
  "except", "for", "from", "in", "inside", "into", "near", "of", "on", "onto",
  "outside", "over", "past", "per", "since", "through", "throughout", "till",
  "to", "toward", "towards", "under", "underneath", "until", "unto", "upon",
  "with", "within", "without",
]);

const NUMBER_WORDS: Record<string, string> = {
  zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6",
  seven: "7", eight: "8", nine: "9", ten: "10", eleven: "11", twelve: "12",
  thirteen: "13", fourteen: "14", fifteen: "15", sixteen: "16",
  seventeen: "17", eighteen: "18", nineteen: "19", twenty: "20", thirty: "30",
  forty: "40", fifty: "50", sixty: "60", seventy: "70", eighty: "80",
  ninety: "90", hundred: "100", thousand: "1000",
  first: "1st", second: "2nd", third: "3rd", fourth: "4th", fifth: "5th",
  sixth: "6th", seventh: "7th", eighth: "8th", ninth: "9th", tenth: "10th",
  eleventh: "11th", twelfth: "12th", thirteenth: "13th", fourteenth: "14th",
  fifteenth: "15th", sixteenth: "16th", seventeenth: "17th",
  eighteenth: "18th", nineteenth: "19th", twentieth: "20th",
};

const IRREGULAR_PLURALS: Record<string, string> = {
  men: "man", women: "woman", children: "child", people: "person",
  feet: "foot", teeth: "tooth", mice: "mouse", geese: "goose", oxen: "ox",
};

function singular(word: string): string {
  if (IRREGULAR_PLURALS[word]) return IRREGULAR_PLURALS[word];
  if (/\d/.test(word)) return word;
  if (word.length > 3 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 3 && /(?:ss|x|z|ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 2 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

/**
 * Strip a trailing "[Set]" and then "(Set)" from a catalog name.
 * Same rule as utils/deckcheck/sameCard.ts uses for its lookup fallback.
 */
export function stripSetSuffix(name: string): string {
  let stripped = name.replace(/\s*\[[^\]]+\]\s*$/, "");
  const match = stripped.match(/\s+\(([A-Za-z0-9][A-Za-z0-9 .''\-]*)\)\s*$/);
  if (match && match[1].length <= 30) {
    stripped = stripped.slice(0, match.index).trim();
  }
  return stripped;
}

/**
 * The name a card goes by: its catalog name without the set suffix, and for a
 * two-name card ("Thomas the Twin / Thomas the Assured (GoC)") the first half.
 */
export function cardTitle(name: string): string {
  return stripSetSuffix(name).split(" / ")[0].trim();
}

/**
 * What a promo's name can still carry once its set is off: the art ("Son of God
 * [Tomb]"), a nickname ('Son of God "Manger"') or the year ("Son of God (2019)").
 * "(I/J+)" is a set the suffix rule misses. Other round brackets stay, since
 * "Bow and Arrow (Gold)" and "(Gray)" are two cards.
 */
const PRINTING_NOTE = /\s+(?:\[[^\]]+\]|"[^"]+"|\(\d{4}\)|\(I\/J\+\))\s*$/;

export function sameNameKey(name: string): string {
  return cardTitle(name)
    .replace(PRINTING_NOTE, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['‘’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((word) => NUMBER_WORDS[word] ?? word)
    .filter((word) => !ARTICLES.has(word) && !PREPOSITIONS.has(word))
    .map(singular)
    .join("");
}

/**
 * The card icons a name match may join on, or none.
 *
 * Deck Building Rules 2.0, "Same Card": cards that are "NOT generic characters
 * or Lost Souls, but have the same name and same card icon" are the same card.
 * Characters are left out: a generic character is only the same card with the
 * same art, which a name can't tell, so characters join only through
 * duplicate_card_groups. Brigade is not part of the icon ("different versions
 * of the same card ... having different numbers of brigades").
 */
function nameMatchIcons(card: ResolvedCard): string[] {
  const type = card.type.toLowerCase();
  if (!type || /hero|evil character|lost soul|token/.test(type)) return [];
  return type
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean);
}

/** Sets that print another set's cards again in the same art. */
const REPRINT_OF: Record<string, string> = {
  K1P: "K",
  L1P: "L",
  "T2C (AB)": "T2C",
  "RoJ (AB)": "RoJ",
  "CoW (AB)": "CoW",
};

/**
 * A key two printings of a character share when one is the 1st print or the
 * alternate border of the other, else null. The art is the same, so this holds
 * for a generic character too. Only the set's own tag comes off the name:
 * "Cherubim [Blake] [T2C AB]" matches "Cherubim [Blake]", not "[Unknown]".
 */
function reprintKey(card: ResolvedCard): string | null {
  if (!/hero|evil character/i.test(card.type)) return null;
  const name = card.name
    .replace(/\s*[[(](?:1st Print - )?(?:K|L|T2C|RoJ|CoW)(?: AB)?[\])]\s*$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return `print:${name}|${REPRINT_OF[card.set] ?? card.set}`;
}

// ---------------------------------------------------------------------------
// Type categories and brigades
// ---------------------------------------------------------------------------

/**
 * Get a high-level type category for a card. Cards with different type
 * categories are fundamentally different cards even if they share a name.
 * E.g., "Brass Serpent" the Enhancement and "Brass Serpent" the Artifact.
 *
 * For dual-type cards (e.g., "Hero/Enhancement"), the primary type wins:
 * character types take precedence over enhancement.
 */
function getTypeCategory(type: string): string {
  const t = type.toLowerCase();
  if (t.includes("lost soul")) return "lost_soul";
  if (t.includes("dominant")) return "dominant";
  // Character types take precedence for dual-type cards like "Hero/Enhancement"
  if (t.includes("evil character")) return "evil_character";
  if (t.includes("hero")) return "hero";
  if (t.includes("artifact")) return "artifact";
  if (t.includes("fortress")) return "fortress";
  if (t.includes("covenant")) return "covenant";
  if (t.includes("curse")) return "curse";
  if (t.includes("site")) return "site";
  if (t.includes("city")) return "city";
  if (t.includes("enhancement") || t === "ge" || t === "ee") return "enhancement";
  if (/^(ge|ee)\/(ge|ee)$/.test(t)) return "enhancement";
  return t || "unknown";
}

/**
 * True when one part of a dual type is an Enhancement ("GE/Evil Character",
 * "Hero/GE"). Such a card also shares the Enhancement icon, so it stays with
 * Enhancement-only versions of itself: The First Seal (GE) and First Seal,
 * Conquer (GE/Evil Character) are one card.
 */
function hasEnhancementPart(type: string): boolean {
  return type
    .toLowerCase()
    .split("/")
    .some((part) => ["ge", "ee", "enhancement"].includes(part.trim()));
}

/** "Hero/Evil Character": one card with a good and an evil identity. */
function isHeroEvilDual(type: string): boolean {
  const t = type.toLowerCase();
  return t.includes("hero") && t.includes("evil character");
}

/**
 * Normalize a brigade string for comparison.
 * Lowercases, trims, sorts slash-separated parts, and deduplicates.
 */
function normalizeBrigade(brigade: string): string {
  if (!brigade || brigade.trim() === "") return "";
  const lower = brigade.toLowerCase().trim();
  if (lower === "colorless") return "";
  return lower
    .split(/[/,]/)
    .map((b) => b.trim())
    .filter((b) => b.length > 0)
    .sort()
    .join("/");
}

/**
 * Split a card group into sub-groups when cards have fundamentally different
 * type categories or, for characters only grouped by name, different brigades.
 *
 * This handles cases like:
 * - "Brass Serpent" Enhancement vs Artifact → different type categories → split
 * - "Panic Demon (Black)" vs "Panic Demon (Brown)" → different brigades → split
 * - Same card reprinted in same brigade → stays grouped (correct)
 *
 * Lost Souls are NOT split by brigade (they have their own grouping logic).
 */
function refineCardGroup(group: CardGroup): CardGroup[] {
  if (group.cards.length <= 1) return [group];

  // Groups formed via duplicate_card_groups (groupId set) are authoritative —
  // the database explicitly says "these are the same card." Different brigade
  // printings of the same character (e.g., Daniel, the Treasured [White] and
  // Daniel, the Apocalyptist [Green/White]) intentionally share a group, so
  // brigade-splitting would defeat the rule. Type-category splitting still
  // applies as a safety net against misclassified groups (e.g., an Enhancement
  // and an Artifact mistakenly sharing a group).
  const splitByBrigade = group.groupId == null;

  const subMap = new Map<string, CardGroup>();

  for (const card of group.cards) {
    const typeCategory = getTypeCategory(card.type);
    // Brigade splitting is a stand-in for "different art" on generic
    // characters. Other cards are the same card across brigades.
    const isCharacter = typeCategory === "hero" || typeCategory === "evil_character";
    const brigade =
      splitByBrigade && isCharacter ? normalizeBrigade(card.brigade) : "";
    const key = `${typeCategory}::${brigade}`;

    const existing = subMap.get(key);
    if (existing) {
      existing.cards.push(card);
      existing.totalQuantity += card.quantity;
    } else {
      subMap.set(key, {
        canonicalName:
          group.groupId != null ? group.canonicalName : card.canonicalName ?? group.canonicalName,
        groupId: group.groupId,
        cards: [card],
        totalQuantity: card.quantity,
      });
    }
  }

  // A character sub-group with an Enhancement part (a dual like "GE/Evil
  // Character") absorbs the Enhancement sub-group: they share that icon.
  const enhancement = subMap.get("enhancement::");
  if (enhancement) {
    const dual = Array.from(subMap.entries()).find(
      ([key, sub]) =>
        key !== "enhancement::" && sub.cards.some((c) => hasEnhancementPart(c.type))
    );
    if (dual) {
      dual[1].cards.push(...enhancement.cards);
      dual[1].totalQuantity += enhancement.totalQuantity;
      subMap.delete("enhancement::");
    }
  }

  // A Hero/Evil Character dual shares an alignment with a good-only and with
  // an evil-only version of itself, so it counts with each, while those two
  // stay apart (the rule CHARACTER_ALIASES in rules.ts applies to cards with
  // no group). Character precedence filed it with the Evil Characters; add it
  // to the Heroes too. buildCardGroups drops whichever group ends up inside
  // the other.
  const heroes = subMap.get("hero::");
  if (heroes) {
    for (const card of group.cards) {
      if (!isHeroEvilDual(card.type) || heroes.cards.includes(card)) continue;
      heroes.cards.push(card);
      heroes.totalQuantity += card.quantity;
    }
  }

  // If no splitting occurred, return original group unchanged
  if (subMap.size === 1) return [group];

  return Array.from(subMap.values());
}

// ---------------------------------------------------------------------------
// Building groups
// ---------------------------------------------------------------------------

/** Every duplicate_card_groups group a resolved card is in. */
function groupsOf(card: ResolvedCard): { groupId: number; canonicalName: string }[] {
  if (card.duplicateGroups?.length) return card.duplicateGroups;
  if (card.duplicateGroupId != null) {
    return [{ groupId: card.duplicateGroupId, canonicalName: card.canonicalName ?? card.name }];
  }
  return [];
}

/**
 * Build card groups from resolved cards. Cards join the same group when:
 * - they share a duplicate_card_groups group, or
 * - they have the same full name, or
 * - they are not characters or Lost Souls and have the same name under the
 *   REG's Name rule (sameNameKey) and share a card icon, or
 * - they are characters, and one is the 1st print or alternate border of the
 *   other (reprintKey).
 *
 * A card in several groups (The Four Living Creatures, in a group with each
 * Creature) is counted in each of them; the groups stay separate, so two
 * different Creatures never count as one card.
 *
 * After grouping, groups are refined to split cards that have fundamentally
 * different type categories (e.g., Enhancement vs Artifact) or, for
 * characters grouped only by name, different brigades. A group whose cards
 * all sit in another group is dropped, so one problem is reported once.
 */
export function buildCardGroups(allCards: ResolvedCard[]): CardGroup[] {
  // Union-find over bucket keys: "id:<groupId>", "name:<full name>",
  // "same:<name key>|<icon>", "print:<name>|<set>".
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    let root = k;
    while (parent.get(root) !== root) root = parent.get(root)!;
    parent.set(k, root);
    return root;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };
  const add = (k: string) => {
    if (!parent.has(k)) parent.set(k, k);
  };

  const bucketsOf = (card: ResolvedCard): string[] => {
    const groups = groupsOf(card);
    return groups.length > 0
      ? groups.map((g) => `id:${g.groupId}`)
      : [`name:${card.name.toLowerCase()}`];
  };
  const canonicalById = new Map<string, string>();
  for (const card of allCards) {
    for (const g of groupsOf(card)) canonicalById.set(`id:${g.groupId}`, g.canonicalName);
  }

  // A dual printing (GE/EE) shares an icon with a GE-only and an EE-only
  // version of its name, but those two are different cards (War in Heaven vs
  // War in the Heavens). When a name has both, match on the exact icons only.
  const singleIcons = new Map<string, Set<string>>();
  for (const card of allCards) {
    const icons = nameMatchIcons(card);
    if (icons.length !== 1) continue;
    const key = sameNameKey(card.name);
    if (!singleIcons.has(key)) singleIcons.set(key, new Set());
    singleIcons.get(key)!.add(icons[0]);
  }

  for (const card of allCards) {
    const buckets = bucketsOf(card);
    buckets.forEach(add);
    // A card in several groups would join them all through this one key.
    const reprint = buckets.length === 1 ? reprintKey(card) : null;
    if (reprint) {
      add(reprint);
      union(buckets[0], reprint);
    }
    const nameKey = sameNameKey(card.name);
    const icons = nameMatchIcons(card);
    if (!nameKey || icons.length === 0) continue;
    const singles = singleIcons.get(nameKey);
    const exactOnly = !!singles && singles.has("ge") && singles.has("ee");
    for (const icon of exactOnly ? [[...icons].sort().join("/")] : icons) {
      const same = `same:${nameKey}|${icon}`;
      add(same);
      for (const bucket of buckets) union(bucket, same);
    }
  }

  const merged = new Map<string, CardGroup & { idKey?: string }>();
  for (const card of allCards) {
    for (const bucket of bucketsOf(card)) {
      const root = find(bucket);
      const existing = merged.get(root);
      if (existing) {
        if (existing.cards.includes(card)) continue;
        existing.cards.push(card);
        existing.totalQuantity += card.quantity;
        if (!existing.idKey && bucket.startsWith("id:")) existing.idKey = bucket;
      } else {
        merged.set(root, {
          canonicalName: card.name,
          cards: [card],
          totalQuantity: card.quantity,
          idKey: bucket.startsWith("id:") ? bucket : undefined,
        });
      }
    }
  }

  const refined: CardGroup[] = [];
  for (const { idKey, ...group } of merged.values()) {
    // A duplicate_card_groups group names the result; a name match of
    // different printings is named for the card without its set.
    if (idKey) {
      group.groupId = Number(idKey.slice(3));
      group.canonicalName = canonicalById.get(idKey) ?? group.canonicalName;
    } else if (group.cards.some((c) => c.name !== group.cards[0].name)) {
      group.canonicalName = stripSetSuffix(group.cards[0].name);
    }
    refined.push(...refineCardGroup(group));
  }
  return dropContainedGroups(refined);
}

/** Drop groups whose cards all sit in another group (keep one of equals). */
function dropContainedGroups(groups: CardGroup[]): CardGroup[] {
  return groups.filter((group, i) =>
    !groups.some((other, j) => {
      if (j === i || other.cards.length < group.cards.length) return false;
      if (!group.cards.every((c) => other.cards.includes(c))) return false;
      // Equal sets: keep the first one.
      return other.cards.length > group.cards.length || j < i;
    })
  );
}
