/**
 * How likely each player is to win from a table, for the AI opponent.
 *
 * Fitted, not guessed: a logistic regression on who won. It learned from 499,000
 * positions in 37,000 quick games, then from 16,500 positions in 1,278 games the
 * thinking AI played against itself (December 2026). On games it had not seen it
 * named the winner 75.5% of the time; the hand-grouped values before it, 73.1%.
 * Everything is in log-odds, and only the difference between the players counts.
 */

import { defOf, sharesBrigade, type BattleState, type Card, type Player } from './engine';

/** Each card, with its twin in the other deck: what it is worth in hand, on the table, in the deck and in the Reserve. */
const CARD_WORTH: [names: string[], hand: number, table: number, deck: number, reserve: number][] = [
  [["Aaron, Moses' Brother", "The Prophet of God"], -0.042, 0.227, 0.066, 0],
  [["Abandoned", "Evade"], 0.209, 0, 0.292, 0],
  [["Abiathar", "Miriam"], -0.005, 0.176, 0.088, 0],
  [["Abigail", "Joshua, the Faithful"], -0.19, 0.067, -0.092, 0],
  [["Abishai"], -0.109, 0.006, 0.141, -0.15],
  [["Abusive Taskmaster"], -0.2, 0.081, -0.156, 0],
  [["Altar of Burnt Offering", "David's Harp"], 0.082, 0.34, -0.185, 0],
  [["Bravery of David", "Provisions in the Desert"], -0.069, 0, 0.059, 0],
  [["Burning Bush", "Given to Israel"], 0.082, 0, 0.191, 0],
  [["Burning Incense", "David's Music"], 0.035, 0, 0.134, 0],
  [["Company of Prophets", "Generations of Priests"], -0.141, 0.055, 0.03, 0],
  [["Consecration", "Food for the Priests"], 0.082, 0, 0.158, 0],
  [["Consecration of Priests", "Counsel for the King"], 0.08, 0, 0.198, 0],
  [["Covenant with David", "Covenant with Moses"], 0.281, 0.144, 0.382, 0.357],
  [["Daughters of Midian"], -0.104, 0.003, -0.005, 0],
  [["David, Giant Slayer"], -0.086, 0.112, -0.015, 0],
  [["David's Messengers"], -0.134, 0.088, -0.044, 0],
  [["David's Prayer", "Moshe"], -0.207, 0, -0.01, 0],
  [["David's Spies"], -0.148, -0.034, 0.004, 0.053],
  [["David's Tent", "Wilderness of Sinai"], 0.02, 0.122, -0.044, 0],
  [["David's Victory", "Swept into the Sea"], 0.057, 0, 0.182, 0],
  [["Displeased Philistines", "Ruthless"], 0.195, 0, 0.22, 0],
  [["Divination", "Taking the Ark"], -0.046, 0, 0.038, 0],
  [["Egyptian Archer", "Philistine Archer"], -0.219, 0.007, -0.024, 0],
  [["Egyptian Charioteers", "Philistine Charioteers"], -0.158, 0.002, -0.076, 0],
  [["Egyptian Chariots", "Philistine Chariots"], -0.037, 0.051, 0.068, 0.14],
  [["Egyptian Horsemen", "Philistine Raiders"], -0.168, 0.034, -0.103, 0],
  [["Egyptian Soothsayers", "Priests of Dagon"], -0.169, 0.051, -0.004, 0],
  [["Egyptian Spear", "Goliath's Spear"], 0.048, 0.253, 0.114, 0],
  [["Eleazar, Son of Aaron", "Samuel, the Anointer"], -0.092, 0.125, 0.152, 0],
  [["Gad, David's Chosen", "Jethro, Priest of Midian"], -0.207, 0.031, -0.105, 0],
  [["Gathering Soothsayers", "Gathering the Armies"], 0.291, 0, 0.429, 0],
  [["Goliath, Fear Bringer", "Pharaoh, Ramses II"], 0.074, 0.274, 0.376, 0],
  [["Goliath's Curse"], 0.108, 0.119, 0.043, 0.162],
  [["Hannah", "Ithamar, Son of Aaron"], -0.217, -0.046, -0.048, 0],
  [["Jonathan, the Devoted"], 0.04, 0.196, 0.201, 0],
  [["King Achish", "The Murdering Pharaoh"], -0.175, 0.077, -0.055, 0],
  [["Lord of Armies", "Pillar of Fire"], 0.649, 0, 0.448, 0],
  [["Loyalty to David", "Water from a Rock"], 0.459, 0, 0.435, 0.359],
  [["Make Bricks!", "No Blacksmiths in Israel"], 0.014, 0, 0.093, 0],
  [["Moses kills Egyptian", "Taunting the Lord"], 0.176, 0, 0.273, 0],
  [["Moses, the Deliverer"], -0.062, 0.135, 0.002, 0],
  [["Murderous Command", "Warrior Overtaken"], -0.003, 0, 0.097, 0],
  [["Observe the Sabbath", "You Will Be Well"], 0.276, 0, 0.25, 0],
  [["Ordained Priests", "Procession of Prophets"], -0.037, 0.104, 0.079, 0],
  [["Pharaoh's Army", "Philistine Army"], -0.091, 0.117, 0.004, 0],
  [["Pharaoh's Curse"], 0.2, 0.313, 0.222, 0.207],
  [["Pharaoh's Officials"], -0.205, 0.026, -0.044, 0],
  [["Philistine Governors"], -0.268, -0.024, -0.162, 0],
  [["Quaking with Fear", "Thrown into the Nile"], 0.294, 0, 0.313, 0],
  [["Samuel's Edict", "Slain by Levites"], 0.043, 0, 0.138, 0],
  [["Soldiers at Aphek"], -0.155, 0.112, -0.03, 0],
  [["Son of God"], 0.723, 0, 0.877, 0],
  [["Subjugating Egyptians", "Terrifying Philistines"], -0.307, -0.1, -0.116, -0.04],
  [["The Israelite Foremen"], -0.156, 0.105, 0.053, -0.111],
  [["The Tribal Elders"], 0.124, 0.247, 0.174, 0],
  [["Women of Israel"], -0.196, -0.053, -0.072, -0.103],
];

/** What the rest of the table is worth. A list is read by how many there are. */
const WORTH = {
  /** Lost Souls rescued: the third and fourth are worth more than the first. */
  rescued: [0, 0.881, 1.938, 3.044, 4.781],
  /** Own Lost Souls the other player could rescue, the last for 4 or more. */
  inBondage: [0, -0.584, -0.724, -0.672, -0.69],
  soulInDeck: -0.071,
  /** Any card in hand, on top of its own worth, and each one over 8. */
  inHand: 0.238,
  overEight: -0.01,
  /** Son of God, by Lost Souls rescued. */
  sonOfGod: [0, 0, 0, 0.612, 1.455],
  /** Evil Characters and Heroes in hand and territory. From 3 on it makes no difference. */
  evilCharacters: [0.011, -0.037, -0.064],
  heroes: [0.064, -0.157, -0.114],
  /** Enhancements in hand that one of those can use. */
  goodPlay: 0.088,
  evilPlay: 0.068,
  /** Pharaoh, Ramses II or Goliath, Fear Bringer, free to block. */
  protectedBlocker: 0.348,
  /** For every 4 points of strength and toughness of the best one. */
  bestHero: 0.064,
  bestEvilCharacter: 0.033,
  /** Fewer than 9 cards left in the deck. */
  lowDeck: -0.27,
};

const PLACE = { hand: 1, territory: 2, pile: 2, deck: 3, reserve: 4 } as const;
const BY_NAME = new Map(CARD_WORTH.flatMap((row) => row[0].map((name) => [name, row] as const)));

function standingOf(s: BattleState, p: Player): number {
  let total = 0;
  let rescued = 0;
  let inBondage = 0;
  let inDeck = 0;
  let inHand = 0;
  let sonOfGod = false;
  let bestHero = 0;
  let bestEvil = 0;
  const heroes: Card[] = [];
  const evils: Card[] = [];
  const enhancements: Card[] = [];
  for (const c of s.cards) {
    if (c.zone === 'redeemed' && c.side === p) rescued++;
    if (c.owner !== p) continue;
    if (c.zone === 'bondage') {
      inBondage++;
      continue;
    }
    const def = defOf(c);
    if (def.kind === 'lostSoul') {
      if (c.zone === 'deck') total += WORTH.soulInDeck;
      continue;
    }
    const place = PLACE[c.zone as keyof typeof PLACE];
    if (!place) continue;
    total += BY_NAME.get(c.name)![place];
    if (c.zone === 'deck') inDeck++;
    if (c.zone === 'hand') inHand++;
    else if (c.zone !== 'territory') continue;
    if (def.kind === 'hero') {
      heroes.push(c);
      bestHero = Math.max(bestHero, def.good[0] + def.good[1]);
    } else if (def.kind === 'evilCharacter') {
      evils.push(c);
      bestEvil = Math.max(bestEvil, def.evil[0] + def.evil[1]);
      if (def.text.startsWith('Protect')) total += WORTH.protectedBlocker;
    } else if (def.kind === 'enhancement' && c.zone === 'hand') enhancements.push(c);
    else if (c.name === 'Son of God') sonOfGod = true;
  }
  for (const e of enhancements) {
    if (defOf(e).goodUse && heroes.some((c) => sharesBrigade(c, e))) total += WORTH.goodPlay;
    if (defOf(e).evilUse && evils.some((c) => sharesBrigade(c, e))) total += WORTH.evilPlay;
  }
  return total + (WORTH.rescued[rescued] ?? 0) + WORTH.inBondage[Math.min(4, inBondage)]
    + WORTH.inHand * inHand + WORTH.overEight * Math.max(0, inHand - 8) + (sonOfGod ? WORTH.sonOfGod[rescued] ?? 0 : 0)
    + (WORTH.evilCharacters[evils.length] ?? 0) + (WORTH.heroes[heroes.length] ?? 0)
    + WORTH.bestHero * Math.floor(bestHero / 4) + WORTH.bestEvilCharacter * Math.floor(bestEvil / 4)
    + (inDeck < 9 ? WORTH.lowDeck : 0);
}

/** How likely `me` is to win, 0 to 1. */
export const chanceOf = (s: BattleState, me: Player): number => 1 / (1 + Math.exp(standingOf(s, me === 0 ? 1 : 0) - standingOf(s, me)));
