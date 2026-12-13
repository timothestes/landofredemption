import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { CARDS } from "../lookup";
import { SET_YEARS } from "../setYears";
import {
  CARD_SET_GROUPS,
  CARD_SETS,
  officialSetsFor,
  parseSetParam,
  setBrowseHref,
  setBySlug,
  setForOfficialSet,
  setGroup,
  setYear,
  withSetPicked,
  ytgUrl,
} from "../sets";

const PUBLIC = join(__dirname, "..", "..", "..", "public");

describe("the set list covers the catalog", () => {
  const officialSets = [...new Set(CARDS.map((c) => c.officialSet))];

  // A new set in the catalog fails here until it is added to CARD_SETS,
  // so it can't go missing from /sets and the builder's Set filter.
  it("puts every catalog set under exactly one entry", () => {
    const missing = officialSets.filter((s) => !setForOfficialSet(s));
    expect(missing).toEqual([]);
    const claimed = CARD_SETS.flatMap((s) => s.officialSets);
    expect(claimed.length).toBe(new Set(claimed).size);
  });

  it("names no set the catalog doesn't have", () => {
    const known = new Set(officialSets);
    const unknown = CARD_SETS.flatMap((s) => s.officialSets).filter((s) => !known.has(s));
    expect(unknown).toEqual([]);
  });

  it("folds alternate borders, 1st prints and tokens into their set", () => {
    expect(setForOfficialSet("Times to Come (Alternate Border)")?.slug).toBe("times-to-come");
    expect(setForOfficialSet("K Starter (1st Print)")?.slug).toBe("k-starter");
    expect(setForOfficialSet("Gospel of Christ Token")?.slug).toBe("gospel-of-christ");
    expect(setForOfficialSet("Promo2026")?.slug).toBe("promo");
    // Main Unlimited reprints Main card for card; folding it would double every card.
    expect(setForOfficialSet("Main Unlimited")?.slug).toBe("main-unlimited");
  });
});

describe("each set entry", () => {
  it("has a unique, URL-safe slug", () => {
    const slugs = CARD_SETS.map((s) => s.slug);
    expect(slugs.length).toBe(new Set(slugs).size);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9-]+$/);
  });

  it("has a picture that exists", () => {
    const imgFiles = new Set(CARDS.map((c) => c.imgFile));
    for (const set of CARD_SETS) {
      const p = set.picture;
      if (p.kind === "card") expect(imgFiles.has(p.imgFile), `${set.slug}: ${p.imgFile}`).toBe(true);
      else expect(existsSync(join(PUBLIC, p.src)), `${set.slug}: ${p.src}`).toBe(true);
    }
  });

  it("takes its year from a known set code; only Promo and Fundraiser have none", () => {
    for (const set of CARD_SETS) {
      if (set.yearCode !== undefined) expect(SET_YEARS[set.yearCode], set.slug).toBeTypeOf("number");
    }
    expect(CARD_SETS.filter((s) => s.yearCode === undefined).map((s) => s.slug)).toEqual(["promo", "fundraiser"]);
  });

  it("lists newest first, with the undated sets last", () => {
    const years = CARD_SETS.map((s) => setYear(s) ?? -Infinity);
    for (let i = 1; i < years.length; i++) expect(years[i], CARD_SETS[i].slug).toBeLessThanOrEqual(years[i - 1]);
  });
});

describe("set helpers", () => {
  it("builds the builder link, which turns off the Limited default", () => {
    expect(setBrowseHref("end-of-times")).toBe("/decklist/card-search?set=end-of-times&legality=Unlimited");
  });

  it("builds a YTG product link", () => {
    expect(ytgUrl("kings-complete-set")).toBe("https://www.yourturngames.biz/products/kings-complete-set");
  });

  it("reads the set param, dropping unknown and repeated slugs", () => {
    expect(parseSetParam("kings,bogus,kings, women")).toEqual(["kings", "women"]);
    expect(parseSetParam(null)).toEqual([]);
    expect(parseSetParam("")).toEqual([]);
  });

  it("expands a set to every catalog name it covers", () => {
    const names = officialSetsFor(["times-to-come"]);
    expect(names.has("Times to Come")).toBe(true);
    expect(names.has("Times to Come (Alternate Border)")).toBe(true);
    expect(officialSetsFor([]).size).toBe(0);
  });

  it("picks a set once, moving Limited to Unlimited and leaving other modes alone", () => {
    expect(withSetPicked([], "women", "Limited")).toEqual({ sets: ["women"], legality: "Unlimited" });
    expect(withSetPicked(["women"], "kings", "Unlimited")).toEqual({ sets: ["women", "kings"], legality: "Unlimited" });
    expect(withSetPicked(["women"], "women", "Limited")).toEqual({ sets: ["women"], legality: "Unlimited" });
    expect(withSetPicked([], "kings", "Paragon")).toEqual({ sets: ["kings"], legality: "Paragon" });
    expect(withSetPicked([], "kings", "Banned")).toEqual({ sets: ["kings"], legality: "Banned" });
  });

  it("groups the whole list by decade, in order, losing no set", () => {
    expect(CARD_SET_GROUPS.map((g) => g.label)).toEqual(["2020s", "2010s", "2000s", "1990s", "Promos"]);
    expect(CARD_SET_GROUPS.flatMap((g) => g.sets)).toEqual(CARD_SETS);
  });

  it("groups by decade, and promos on their own", () => {
    expect(setGroup(setBySlug("end-of-times")!)).toBe("2020s");
    expect(setGroup(setBySlug("main")!)).toBe("1990s");
    expect(setGroup(setBySlug("promo")!)).toBe("Promos");
    expect(setYear(setBySlug("kings")!)).toBe(2003);
  });
});
