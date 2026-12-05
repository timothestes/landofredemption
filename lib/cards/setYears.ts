import { FUNDRAISER_YEARS, PROMO_YEARS } from "./promoYears";

/**
 * The year each printing came out, for the deck builder's Year filter.
 *
 * Keyed by catalog set code (`CardData.set`). A printing's year is its own
 * set's year, so a reprint counts under the year of the reprint, not the year
 * the card first appeared.
 *
 * An alternate-border printing takes its normal set's year.
 *
 * Faith of Our Fathers and Rock of Ages were each extended in 2011 under the
 * same catalog code; every card in them carries the first release's year.
 *
 * A new set needs a line here; __tests__/setYears.test.ts fails until it has
 * one or is listed in SETS_WITHOUT_YEAR.
 */
export const SET_YEARS: Readonly<Record<string, number>> = {
  Main: 1995,
  "Main UL": 1995,
  "1E": 1995,
  "1EU": 1995,
  Prp: 1996,
  Wom: 1997,
  War: 1999,
  "2E": 2000,
  Ap: 2001,
  "2ER": 2002,
  Pat: 2002,
  Ki: 2003,
  "3E": 2004,
  AW: 2004,
  "10A": 2005,
  Pri: 2006,
  FoOF: 2007,
  RoA: 2008,
  TxP: 2009,
  Di: 2010,
  "RoA 3": 2013,
  I: 2013,
  J: 2013,
  TEC: 2014,
  TPC: 2015,
  CoW: 2016,
  RoJ: 2017,
  FoM: 2018,
  // Phase 1 became legal at Christmas 2018; the set counts as 2019.
  PoC: 2019,
  LoC: 2020,
  GoC: 2022,
  "I/J+": 2022,
  // First print came out at 2022 Nationals; the second print is dated 2023.
  K1P: 2022,
  L1P: 2022,
  K: 2023,
  L: 2023,
  IR: 2023,
  // First appeared in Israel's Rebellion packs.
  RR: 2023,
  II: 2024,
  T2C: 2025,
  RR2: 2026,
  EoT: 2026,
  "Pmo-2026": 2026,
};

/**
 * Sets with no single year. Promos and Fundraiser cards span many years: a
 * card gets its year from its name where the name carries one, otherwise
 * from ./promoYears.ts, and a promo that isn't there has no known year.
 */
export const SETS_WITHOUT_YEAR: ReadonlySet<string> = new Set([
  "Pmo-P1",
  "Pmo-P2",
  "Pmo-P3",
  "Fund",
]);

/**
 * The set a printing's year is looked up under: a banned printing and an
 * alternate-border printing both count as their normal set.
 */
export function yearSetOf(set: string): string {
  return set.replace(/ \[Ban\]$/, "").replace(/ \(AB\)$/, "");
}

const FIRST_YEAR = Math.min(...Object.values(SET_YEARS));
const LAST_YEAR = Math.max(...Object.values(SET_YEARS));

/**
 * Every year from the first set to the newest, newest first. Years with no set
 * stay in: a promo can be the only printing of its year (2019, 2021).
 */
export const SET_YEAR_OPTIONS: readonly number[] = Array.from(
  { length: LAST_YEAR - FIRST_YEAR + 1 },
  (_, i) => LAST_YEAR - i,
);

// "Angel of the Lord (2016 Promo)", "Ark of the Covenant [2024 - Winner]"
const YEAR_IN_NAME = /[[(][^\])]*\b((?:19|20)\d\d)\b[^\])]*[\])]/;

/**
 * The year this printing came out, or null when it isn't known. A year in the
 * card name's brackets wins over the set's year: promos are filed under a few
 * catch-all sets, and a promo filed under a real set ("[2022 - GoC P]") still
 * says when it was handed out.
 */
export function cardYear(card: { name: string; set: string }): number | null {
  const named = YEAR_IN_NAME.exec(card.name);
  if (named) return Number(named[1]);
  // Promo names repeat cards from ordinary sets ("Elijah"), so the promo
  // table only answers for the promo sets.
  if (card.set.startsWith("Pmo-") && card.name in PROMO_YEARS) return PROMO_YEARS[card.name];
  if (card.set === "Fund" && card.name in FUNDRAISER_YEARS) return FUNDRAISER_YEARS[card.name];
  return SET_YEARS[yearSetOf(card.set)] ?? null;
}
