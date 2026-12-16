import { describe, it, expect } from "vitest";
import type { ResolvedCard } from "../types";
import { buildCardGroups, sameNameKey } from "../cardGroups";
import { checkSpecialAbilityLimit } from "../rules";

function makeCard(overrides: Partial<ResolvedCard> = {}): ResolvedCard {
  return {
    name: "Test Card",
    set: "Test Set",
    quantity: 1,
    isReserve: false,
    type: "GE",
    brigade: "Silver",
    strength: "",
    toughness: "",
    class: "",
    identifier: "",
    specialAbility: "Does a thing.",
    alignment: "Good",
    reference: "",
    imgFile: "",
    legality: "",
    officialSet: "",
    ...overrides,
  };
}

/** The names that end up in each group with more than one card. */
function multiGroups(cards: ResolvedCard[]): string[][] {
  return buildCardGroups(cards)
    .filter((g) => g.cards.length > 1)
    .map((g) => g.cards.map((c) => c.name).sort());
}

describe("sameNameKey (REG: Name)", () => {
  it.each([
    ["The Seventh Trumpet", "Seventh Trumpet"],
    ["The First Trumpet [EoT]", "The First Trumpet"],
    ["Seven Years of Famine", "7 Years of Famine [RR2]"],
    ["A Child is Born", "The Child is Born (GoC)"],
    ["The Seven Trumpets (RoJ)", "Seven Trumpet"],
    ["Lamb's Book", "Lambs Book"],
    ["Whirlwind / Everlasting Ground", "Whirlwind"],
    ["Son of God [Tomb] [2022 - Seasonal]", "Son of God [K]"],
    ["Son of God (2019) (Promo)", "Son of God [K]"],
    ['Son of God "Manger" (Promo)', "Son of God [K]"],
    ["New Jerusalem (I/J+)", "New Jerusalem (Nats Promo)"],
  ])("%s ~ %s", (a, b) => {
    expect(sameNameKey(a)).toBe(sameNameKey(b));
  });

  it.each([
    ["Seven Years of Famine", "Seven Years of Plenty"],
    ["The First Trumpet", "The Second Trumpet"],
    ["Trumpet Blast", "Trumpet"],
    ["Bow and Arrow (Gold) (Ki)", "Bow and Arrow (Gray) (Ki)"],
  ])("%s ≁ %s", (a, b) => {
    expect(sameNameKey(a)).not.toBe(sameNameKey(b));
  });
});

describe("buildCardGroups: same name + same icon", () => {
  it("joins Trumpet printings across sets", () => {
    expect(
      multiGroups([
        makeCard({ name: "The First Trumpet" }),
        makeCard({ name: "The First Trumpet [EoT]" }),
        makeCard({ name: "Seventh Trumpet" }),
        makeCard({ name: "The Seventh Trumpet [EoT]" }),
      ])
    ).toEqual([
      ["The First Trumpet", "The First Trumpet [EoT]"],
      ["Seventh Trumpet", "The Seventh Trumpet [EoT]"],
    ]);
  });

  it("ignores brigade: Seven Years of Famine and 7 Years of Famine are one card", () => {
    expect(
      multiGroups([
        makeCard({ name: "Seven Years of Famine", type: "GE/EE", brigade: "Blue/Gold" }),
        makeCard({ name: "7 Years of Famine [RR2]", type: "GE/EE", brigade: "Blue/Pale Green" }),
        makeCard({ name: "Seven Years of Plenty", type: "GE/EE", brigade: "Blue/Gold" }),
      ])
    ).toEqual([["7 Years of Famine [RR2]", "Seven Years of Famine"]]);
  });

  it("joins A Child is Born and The Child is Born", () => {
    expect(
      multiGroups([
        makeCard({ name: "A Child is Born", brigade: "White" }),
        makeCard({ name: "The Child is Born (GoC)", brigade: "Silver/White" }),
      ])
    ).toEqual([["A Child is Born", "The Child is Born (GoC)"]]);
  });

  it("keeps different icons apart (Enhancement vs Artifact)", () => {
    expect(
      multiGroups([
        makeCard({ name: "Brass Serpent", type: "GE" }),
        makeCard({ name: "Brass Serpent (Roots)", type: "Artifact" }),
      ])
    ).toEqual([]);
  });

  it("keeps GE and EE of the same name apart", () => {
    expect(
      multiGroups([
        makeCard({ name: "Same Name", type: "GE" }),
        makeCard({ name: "Same Name [X]", type: "EE" }),
      ])
    ).toEqual([]);
  });

  it("joins a reprint that became a GE/EE dual (shares the GE icon)", () => {
    expect(
      multiGroups([
        makeCard({ name: "Coat of Many Colors", type: "GE" }),
        makeCard({ name: "Coat of Many Colors (FoM)", type: "GE/EE" }),
      ])
    ).toEqual([["Coat of Many Colors", "Coat of Many Colors (FoM)"]]);
  });

  it("does not chain a GE-only and an EE-only version through a GE/EE dual", () => {
    expect(
      multiGroups([
        makeCard({ name: "War in Heaven", type: "GE" }),
        makeCard({ name: "War in the Heavens", type: "EE", brigade: "Brown" }),
        makeCard({ name: "War in Heaven (RoJ)", type: "GE/EE", brigade: "Silver/Orange" }),
        makeCard({ name: "War in Heaven [EoT]", type: "GE/EE", brigade: "Silver/Orange" }),
      ])
    ).toEqual([["War in Heaven (RoJ)", "War in Heaven [EoT]"]]);
  });

  it("never name-matches characters (generic ones need the same art)", () => {
    expect(
      multiGroups([
        makeCard({ name: "Servant Angel (RoJ)", type: "Hero" }),
        makeCard({ name: "Servant Angel [EoT]", type: "Hero" }),
      ])
    ).toEqual([]);
  });

  it.each([
    ["Cyrus, the Great", "T2C", "Cyrus, the Great [T2C AB]", "T2C (AB)"],
    ["Chaldeans [T2C]", "T2C", "Chaldeans [T2C AB]", "T2C (AB)"],
    ["Cherubim [Blake]", "T2C", "Cherubim [Blake] [T2C AB]", "T2C (AB)"],
    ["Pharaoh Ramses II (1st Print - K)", "K1P", "Pharaoh, Ramses II [K]", "K"],
    ["David's Spies (1st Print - K)", "K1P", "David's Spies [K]", "K"],
    ["Servant Angel (RoJ)", "RoJ", "Servant Angel (RoJ AB)", "RoJ (AB)"],
  ])("joins a character with its 1st-print or alternate-border version: %s", (a, aSet, b, bSet) => {
    const cards = [
      makeCard({ name: a, set: aSet, type: "Hero" }),
      makeCard({ name: b, set: bSet, type: "Hero" }),
    ];
    expect(multiGroups(cards)).toEqual([[a, b].sort()]);
  });

  it("keeps a character's different art apart, in one set or across its alternate border", () => {
    expect(
      multiGroups([
        makeCard({ name: "Cherubim [Blake]", set: "T2C", type: "Hero" }),
        makeCard({ name: "Cherubim [Unknown]", set: "T2C", type: "Hero" }),
        makeCard({ name: "Cherubim [RR2]", set: "RR2", type: "Hero" }),
        makeCard({ name: "The Depraved [Black] [T2C AB]", set: "T2C (AB)", type: "Evil Character" }),
        makeCard({ name: "The Depraved [Brown]", set: "T2C", type: "Evil Character" }),
      ])
    ).toEqual([]);
  });

  it("joins a name match into a duplicate_card_groups group and keeps its name", () => {
    const groups = buildCardGroups([
      makeCard({ name: "Four Horsemen (RoJ)", type: "EE", duplicateGroupId: 1222, canonicalName: "Four Horsemen" }),
      makeCard({ name: "Four Horsemen [EoT]", type: "EE" }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].groupId).toBe(1222);
    expect(groups[0].canonicalName).toBe("Four Horsemen");
  });

  it("names a name-matched group for the card without its set", () => {
    const groups = buildCardGroups([
      makeCard({ name: "The First Trumpet" }),
      makeCard({ name: "The First Trumpet [EoT]" }),
    ]);
    expect(groups.map((g) => g.canonicalName)).toEqual(["The First Trumpet"]);
  });

  it("flags two Trumpet printings in one deck as one card", () => {
    const cards = [
      makeCard({ name: "The Seventh Trumpet" }),
      makeCard({ name: "The Seventh Trumpet [EoT]" }),
    ];
    const issues = checkSpecialAbilityLimit(cards, [], buildCardGroups(cards));
    expect(issues).toHaveLength(1);
    expect(issues[0].message).toContain('"The Seventh Trumpet" and "The Seventh Trumpet [EoT]"');
  });
});

describe("buildCardGroups: duplicate_card_groups groups", () => {
  it("keeps a GE and a GE/Evil Character dual together (The First Seal + First Seal, Conquer)", () => {
    expect(
      multiGroups([
        makeCard({ name: "The First Seal", type: "GE", duplicateGroupId: 9, canonicalName: "The First Seal" }),
        makeCard({ name: "First Seal, Conquer (RoJ)", type: "GE/Evil Character", brigade: "Silver/Crimson/Gray", duplicateGroupId: 9, canonicalName: "The First Seal" }),
      ])
    ).toEqual([["First Seal, Conquer (RoJ)", "The First Seal"]]);
  });

  it("keeps GE and GE/EE printings of one card together", () => {
    expect(
      multiGroups([
        makeCard({ name: "War in Heaven", type: "GE", duplicateGroupId: 761, canonicalName: "War in Heaven" }),
        makeCard({ name: "War in Heaven (RoJ)", type: "GE/EE", brigade: "Silver/Orange", duplicateGroupId: 761, canonicalName: "War in Heaven" }),
      ])
    ).toEqual([["War in Heaven", "War in Heaven (RoJ)"]]);
  });

  it("still splits an Enhancement from an Artifact in one group", () => {
    expect(
      multiGroups([
        makeCard({ name: "Brass Serpent", type: "GE", duplicateGroupId: 5, canonicalName: "Brass Serpent" }),
        makeCard({ name: "Brass Serpent (Roots)", type: "Artifact", duplicateGroupId: 5, canonicalName: "Brass Serpent" }),
      ])
    ).toEqual([]);
  });

  it("counts a Hero/Evil Character dual with the good and the evil version, not them with each other", () => {
    const g = { duplicateGroupId: 40, canonicalName: "Solomon" };
    const good = makeCard({ name: "Solomon", type: "Hero", ...g });
    const evil = makeCard({ name: "King Solomon", type: "Evil Character", ...g });
    const dual = makeCard({ name: "Solomon, the Wise / Solomon, the Idolater (LoC)", type: "Hero/Evil Character", ...g });

    expect(multiGroups([good, evil])).toEqual([]);
    expect(multiGroups([good, dual])).toEqual([["Solomon", "Solomon, the Wise / Solomon, the Idolater (LoC)"]]);
    expect(multiGroups([evil, dual])).toEqual([["King Solomon", "Solomon, the Wise / Solomon, the Idolater (LoC)"]]);
    expect(multiGroups([good, evil, dual]).sort()).toEqual([
      ["King Solomon", "Solomon, the Wise / Solomon, the Idolater (LoC)"],
      ["Solomon", "Solomon, the Wise / Solomon, the Idolater (LoC)"],
    ]);
  });

  it("still keeps a purely good and a purely evil version apart", () => {
    expect(
      multiGroups([
        makeCard({ name: "Joash, Child King", type: "Hero", duplicateGroupId: 7, canonicalName: "Joash" }),
        makeCard({ name: "Joash, the Murderer", type: "Evil Character", duplicateGroupId: 7, canonicalName: "Joash" }),
      ])
    ).toEqual([]);
  });

  it("counts a card in several groups against each, without joining the others", () => {
    const hub = { groupId: 0, canonicalName: "" };
    const fourLiving = makeCard({
      name: "The Four Living Creatures (RoJ)",
      type: "Hero",
      duplicateGroupId: 21,
      canonicalName: "The First Creature",
      duplicateGroups: [
        { ...hub, groupId: 21, canonicalName: "The First Creature" },
        { ...hub, groupId: 22, canonicalName: "The Second Creature" },
      ],
    });
    const first = makeCard({ name: "The First Creature", type: "Hero", duplicateGroupId: 21, canonicalName: "The First Creature" });
    const second = makeCard({ name: "The Second Creature", type: "Hero", duplicateGroupId: 22, canonicalName: "The Second Creature" });

    expect(multiGroups([first, second])).toEqual([]);
    expect(multiGroups([fourLiving, first, second])).toEqual([
      ["The First Creature", "The Four Living Creatures (RoJ)"],
      ["The Four Living Creatures (RoJ)", "The Second Creature"],
    ]);
    // Alone, it is one group, not one per membership.
    expect(buildCardGroups([fourLiving])).toHaveLength(1);
  });

  it("keeps The First Seal and Conquer, the White Rider apart unless the RoJ dual is there", () => {
    const seal = makeCard({ name: "The First Seal", type: "GE", duplicateGroupId: 31, canonicalName: "The First Seal" });
    const dual = makeCard({
      name: "First Seal, Conquer (RoJ)",
      type: "GE/Evil Character",
      duplicateGroupId: 31,
      canonicalName: "The First Seal",
      duplicateGroups: [
        { groupId: 31, canonicalName: "The First Seal" },
        { groupId: 32, canonicalName: "Conquer, the White Rider" },
      ],
    });
    const rider = makeCard({ name: "Conquer, the White Rider", type: "Evil Character", duplicateGroupId: 32, canonicalName: "Conquer, the White Rider" });

    expect(multiGroups([seal, rider])).toEqual([]);
    expect(multiGroups([dual, rider])).toEqual([["Conquer, the White Rider", "First Seal, Conquer (RoJ)"]]);
    expect(multiGroups([seal, dual])).toEqual([["First Seal, Conquer (RoJ)", "The First Seal"]]);
  });

  it("still splits same-named characters with no group by brigade", () => {
    expect(
      multiGroups([
        makeCard({ name: "Panic Demon", type: "Evil Character", brigade: "Black" }),
        makeCard({ name: "Panic Demon", type: "Evil Character", brigade: "Brown" }),
      ])
    ).toEqual([]);
  });
});
