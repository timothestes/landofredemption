import { describe, it, expect } from "vitest";
import { CARDS, type CardData } from "@/lib/cards/lookup";
import { compareCardsDefault, sortCardsDefault } from "@/lib/cards/defaultSort";

// The printed numbers in scripts/data/card-numbers.json against the sort that
// uses them (lib/cards/defaultSort.ts).

const key = (c: CardData) => `${c.name}|${c.set}`;
const numberedSets = [...new Set(CARDS.filter((c) => c.number).map((c) => c.officialSet))];

// A fixed shuffle, so a failure reproduces.
function shuffled<T>(items: readonly T[], seed: number): T[] {
  const out = [...items];
  let s = seed;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) % 2147483648;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

describe("print order of each numbered set", () => {
  it("covers the sets read off the card images", () => {
    expect(numberedSets).toEqual(expect.arrayContaining(["Persecuted Church", "Roots", "L Starter", "Gospel of Christ"]));
  });

  it.each(numberedSets)("%s sorts the same whatever order its cards come in", (set) => {
    const cards = CARDS.filter((c) => c.officialSet === set);
    const once = sortCardsDefault(cards).map(key);
    for (const input of [[...cards].reverse(), shuffled(cards, 1), shuffled(cards, 2)]) {
      expect(sortCardsDefault(input).map(key)).toEqual(once);
    }
  });

  it.each(numberedSets)("%s lists each run of numbers in order", (set) => {
    const runs = new Map<string, number[]>();
    for (const c of sortCardsDefault(CARDS.filter((x) => x.officialSet === set))) {
      const m = /^([A-Za-z]*)(\d+)$/.exec(c.number ?? "");
      if (!m) continue;
      runs.set(m[1], [...(runs.get(m[1]) ?? []), parseInt(m[2], 10)]);
    }
    for (const [run, numbers] of runs) {
      expect(numbers, `${set} ${run || "plain"} run`).toEqual([...numbers].sort((a, b) => a - b));
    }
  });
});

describe("the whole catalog in one list", () => {
  it("keeps every card outside End of Times where the default rules put it", () => {
    // An older set's print order crosses section lines (Persecuted Church's
    // Holy Grail prints as card 86), so in a mixed list only End of Times is
    // dealt by number.
    const sorted = sortCardsDefault(CARDS);
    const byRules = [...CARDS].sort(compareCardsDefault);
    const moved = sorted.filter((c, i) => c.set !== "EoT" && c !== byRules[i]).map(key);
    expect(moved).toEqual([]);
  });
});
