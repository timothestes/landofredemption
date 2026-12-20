import { describe, it, expect } from "vitest";
import { CARDS } from "@/lib/cards/lookup";
import { CARD_SETS, setBySlug, setCardListHref } from "@/lib/cards/sets";
import { setCardList } from "@/lib/cards/setCardList";

const listOf = (slug: string) => setCardList(setBySlug(slug)!);
// Counts come from the catalog, so a card released into a set later doesn't
// turn these red.
const countIn = (officialSet: string) => CARDS.filter((c) => c.officialSet === officialSet).length;
// "12. Name", "L1. Name", or "- Name" for a card that prints no number in a
// set that prints them.
const ENTRY = /^(?:([0-9A-Z]+)\.|-) (.+)$/;
const entries = (text: string) =>
  text.split("\n").flatMap((line) => {
    const m = line.match(ENTRY);
    return m ? [{ number: m[1] ?? "", name: m[2] }] : [];
  });

describe("setCardList", () => {
  it("lists End of Times by its printed numbers, without the [EoT] tag", () => {
    const text = listOf("end-of-times");
    expect(text.startsWith(`End of Times (2026)\n\n${countIn("End of Times")} cards\n1. `)).toBe(true);
    expect(text).toContain("1. Alpha and Omega\n2. Word of the Lord\n3. Armageddon\n");
    expect(text).toContain("L1. Golden Censer\n");
    expect(text).not.toContain("[EoT]");
    expect(entries(text)).toHaveLength(countIn("End of Times"));
  });

  it("numbers a set without printed numbers 1 to N", () => {
    const list = entries(listOf("kings"));
    expect(list).toHaveLength(countIn("Kings"));
    expect(list.map((e) => e.number)).toEqual(list.map((_, i) => String(i + 1)));
  });

  it("lists Persecuted Church by the numbers printed on its cards", () => {
    const text = listOf("persecuted-church");
    expect(text.startsWith("Persecuted Church (2015)\n\n93 cards\n1. Letter to the Philippians\n")).toBe(true);
    expect(text).toContain("35. Ephesian Widow\n36. James, Leader in Jerusalem\n37. Paul's Nephew\n");
    expect(text).toContain("86. Holy Grail\n");
    expect(text.endsWith("93. Hymenaeus\n")).toBe(true);
    expect(entries(text).map((e) => e.number)).toEqual(Array.from({ length: 93 }, (_, i) => String(i + 1)));
  });

  it("puts a card that prints no number last in its set's list, without one", () => {
    const list = entries(listOf("roots"));
    expect(list).toHaveLength(countIn("Roots"));
    expect(list.at(-2)!.number).toBe("224");
    expect(list.at(-1)).toEqual({ number: "", name: 'Lost Soul Token "Lost Souls" [Proverbs 2:16-17]' });
  });

  it("lists a set's Legacy Rares after its main run, and continues Roots into Roots 2", () => {
    const goc = entries(listOf("gospel-of-christ"));
    expect(goc.findIndex((e) => e.number === "LR55")).toBe(goc.findIndex((e) => e.number === "258") + 1);
    const roots2 = entries(listOf("roots-2"));
    expect(roots2[0].number).toBe("225");
    expect(roots2.at(-1)!.number).toBe("448");
    expect(roots2.some((e) => e.name.endsWith("[RR2]"))).toBe(false);
  });

  it("drops the set from a verse tag but keeps the verse", () => {
    const soul = CARDS.find((c) => c.officialSet === "Roots 2" && c.name.endsWith("[Psalm 1:4 - RR2]"))!;
    expect(soul).toBeDefined();
    expect(listOf("roots-2")).toContain(`. ${soul.name.replace(" - RR2]", "]")}\n`);
  });

  it("gives each printing of a folded set its own section", () => {
    const text = listOf("times-to-come");
    expect(text).toContain(`\nTimes to Come — ${countIn("Times to Come")} cards\n1. `);
    expect(text).toContain(
      `\nTimes to Come (Alternate Border) — ${countIn("Times to Come (Alternate Border)")} cards\n1. `,
    );
    expect(text).not.toContain("[T2C AB]");
    expect(text).not.toContain("[T2C]");
  });

  it("keeps tags when no one tag stands for the set", () => {
    // 10th Anniversary's (G) and (H) are near even: neither is noise.
    const names = entries(listOf("10th-anniversary")).map((e) => e.name);
    expect(names.some((n) => n.endsWith("(G)"))).toBe(true);
    expect(names.some((n) => n.endsWith("(H)"))).toBe(true);
  });

  it("lists every card of every set exactly once, with no two names alike in a section", () => {
    for (const set of CARD_SETS) {
      const text = setCardList(set);
      const expected = CARDS.filter((c) => set.officialSets.includes(c.officialSet)).length;
      expect(entries(text), set.slug).toHaveLength(expected);
      for (const section of text.split("\n\n")) {
        const names = entries(section).map((e) => e.name);
        expect(new Set(names).size, `${set.slug}: ${section.split("\n")[0]}`).toBe(names.length);
      }
    }
  });

  it("says 1 card, not 1 cards", () => {
    expect(countIn("Prophecies of Christ Token")).toBe(1);
    expect(listOf("prophecies-of-christ")).toContain("\nProphecies of Christ Token — 1 card\n");
  });

  it("leaves the year off an undated set", () => {
    expect(listOf("promo").startsWith("Promo\n")).toBe(true);
  });
});

describe("setCardListHref", () => {
  it("points at the set's text file", () => {
    expect(setCardListHref("end-of-times")).toBe("/sets/end-of-times/card-list.txt");
  });
});
