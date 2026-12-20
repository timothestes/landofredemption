import { CARDS, type CardData } from "./lookup";
import { sortCardsDefault } from "./defaultSort";
import { setYear, type CardSet } from "./sets";

/**
 * A set's card list as plain text: a numbered name per line, in the deck
 * builder's default order, one section per printing (a set's Alternate Border
 * or 1st Print cards get their own). A section whose cards print numbers is
 * listed by them, its few cards that print none (Roots' Lost Soul token) last
 * with a dash: their place in the list is not a card number. A section with no
 * printed numbers is numbered by place.
 *
 * Catalog names carry tags that tell reprints apart across sets ("Isaiah's
 * Call [T2C]", "Glory of the Lord (Ki)"). Inside one set's list the set's own
 * tag is noise, so it goes: the one tag that clearly dominates the set's names
 * (see setTag), whole or as a " - TAG" suffix in a verse tag. Any name that
 * would then match another in its section keeps its tag.
 */
export function setCardList(set: CardSet): string {
  const year = setYear(set);
  const sections = set.officialSets.map((officialSet) => {
    const sorted = sortCardsDefault(CARDS.filter((c) => c.officialSet === officialSet));
    const printed = sorted.some((c) => c.number);
    const cards = printed ? [...sorted.filter((c) => c.number), ...sorted.filter((c) => !c.number)] : sorted;
    const names = shortNames(cards);
    const lines = cards.map((c, i) =>
      printed && !c.number ? `- ${names[i]}` : `${c.number || i + 1}. ${names[i]}`,
    );
    const count = `${cards.length} ${cards.length === 1 ? "card" : "cards"}`;
    const heading = set.officialSets.length === 1 ? count : `${officialSet} — ${count}`;
    return [heading, ...lines].join("\n");
  });
  const title = year === null ? set.name : `${set.name} (${year})`;
  return `${title}\n\n${sections.join("\n\n")}\n`;
}

// A trailing "(…)" or "[…]" tag.
const TAIL_TAG = /\s*(?:\(([^)]*)\)|\[([^\]]*)\])\s*$/;

/**
 * The tag that stands for this printing: the most common trailing tag, used at
 * least 3 times and at least 3 times as often as the next. Near-even tags
 * (10th Anniversary's G and H) are print runs, not noise, so none is picked.
 */
function setTag(cards: readonly CardData[]): string | null {
  const counts = new Map<string, number>();
  for (const c of cards) {
    const m = c.name.match(TAIL_TAG);
    if (!m) continue;
    const tag = (m[1] ?? m[2]).trim();
    counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  const [first, second] = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  if (!first || first[1] < 3) return null;
  if (second && first[1] < 3 * second[1]) return null;
  return first[0];
}

function shortNames(cards: readonly CardData[]): string[] {
  const tag = setTag(cards);
  if (tag === null) return cards.map((c) => c.name);
  const short = cards.map((c) => {
    const m = c.name.match(TAIL_TAG);
    if (!m) return c.name;
    const inner = (m[1] ?? m[2]).trim();
    const head = c.name.slice(0, m.index);
    if (inner === tag) return head;
    const suffix = ` - ${tag}`;
    if (m[2] !== undefined && inner.endsWith(suffix)) return `${head} [${inner.slice(0, -suffix.length)}]`;
    return c.name;
  });
  const seen = new Map<string, number>();
  for (const name of short) seen.set(name, (seen.get(name) ?? 0) + 1);
  return short.map((name, i) => (seen.get(name)! > 1 ? cards[i].name : name));
}
