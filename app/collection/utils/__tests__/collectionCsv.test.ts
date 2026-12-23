import { describe, it, expect } from "vitest";
import { ALL_CARDS } from "@/app/decklist/card-search/data/cardIndex";
import { foilOf } from "@/lib/cards/foil";
import { generateCollectionTxt, generatePricedCsv, parseCollectionFile } from "../collectionCsv";

const promisedLand = ALL_CARDS.find((c) => c.name === "Promised Land [II]")!;
const rahab = ALL_CARDS.find((c) => c.name === "Rahab, the Promised")!;

function roundTrip(entries: Parameters<typeof generateCollectionTxt>[0]) {
  const result = parseCollectionFile(generateCollectionTxt(entries), ALL_CARDS);
  expect(result.errors).toEqual([]);
  return Object.fromEntries(result.rows.map((r) => [r.card.dataLine, r.quantity]));
}

describe("collection export and import", () => {
  it("keeps foil and regular copies apart", () => {
    expect(
      roundTrip([
        { card: promisedLand, quantity: 2 },
        { card: foilOf(promisedLand), quantity: 1 },
        { card: rahab, quantity: 3 },
      ]),
    ).toEqual({ [promisedLand.dataLine]: 2, [foilOf(promisedLand).dataLine]: 1, [rahab.dataLine]: 3 });
  });

  it("imports a card owned only in foil", () => {
    expect(roundTrip([{ card: foilOf(promisedLand), quantity: 1 }])).toEqual({ [foilOf(promisedLand).dataLine]: 1 });
  });

  it("counts a foil mark on a card with no foil as a regular copy", () => {
    expect(roundTrip([{ card: foilOf(rahab), quantity: 1 }])).toEqual({ [rahab.dataLine]: 1 });
  });
});

describe("priced export", () => {
  const entries = [
    { card: promisedLand, quantity: 2 },
    { card: foilOf(promisedLand), quantity: 1 },
    { card: rahab, quantity: 3 },
  ];
  const csv = generatePricedCsv(entries, (c) =>
    c.dataLine === promisedLand.dataLine ? 55 : c.dataLine === foilOf(promisedLand).dataLine ? 350 : null,
  );

  it("prices each printing and leaves an unpriced card blank", () => {
    const lines = csv.split("\n");
    expect(lines[0]).toBe("Quantity,Name,Set Name,Foil,YTG Price,Total,Set Code,ImgFile");
    expect(lines).toContain("2,Promised Land [II],Israel's Inheritance,,55.00,110.00,II,19_Promised-Land-UR");
    expect(lines).toContain("1,Promised Land [II],Israel's Inheritance,Yes,350.00,350.00,II,19_Promised-Land-UR#foil");
    expect(lines.find((l) => l.includes("Rahab"))).toMatch(/^3,"Rahab, the Promised",Israel's Inheritance,,,,/);
  });

  it("imports back to the same collection", () => {
    const result = parseCollectionFile(`\ufeff${csv}`, ALL_CARDS);
    expect(result.errors).toEqual([]);
    expect(result.rows.map((r) => [r.card.dataLine, r.quantity]).sort()).toEqual(
      entries.map((e) => [e.card.dataLine, e.quantity]).sort(),
    );
  });
});
