import type { DeckCardMatch } from '@/lib/cards/cardAbilities';
import { every, holds, inGroup, liesOn, readConditions, type Group, type Table } from './conditions';
import { atWork, noted } from './standingNegate';
import { isCharacter, sentencesOf, type TableCard } from './tableCard';

/**
 * Fortresses that keep characters from being chosen to block or attack.
 *
 * REG 11.1: a choose opponent effect does nothing when a character it targets
 * is protected, which goes for the chosen one and for those it sends home.
 * Protection "from discard" or "from capture" is no help against it. "From
 * harm" is, as who chooses a blocker is good and who chooses an attacker is
 * evil (Glossary, Harm), and so is "from opponents". "In territory" is the
 * Territory of the Fortress's own player (Discord, May 26, 2024).
 *
 * A test fails when a Fortress prints a protection that is not here. Left to
 * the players: Judean Garrison, which may lie there as a Hero, and protection
 * by any other kind of card.
 */
interface Protection {
  /** Only these; any character when left out. */
  who?: Group[];
  /** It says "Heroes" or "good", or "Evil Characters" or "evil". */
  only?: 'Hero' | 'Evil Character';
  /** Only the characters it holds. */
  contents?: true;
  /** "Your characters": not one taken from the other player. */
  your?: true;
  /** From opponents' cards only, so its own player may still choose. */
  fromOpponents?: true;
  /** In battle too, and for `any` in every Territory; otherwise only in its own Territory. */
  reach?: 'battle' | 'any';
  /** The Realm of Greece: "While 2 or more Heroes are in battle, protect Greeks from Heroes." */
  fromTwoHeroes?: true;
}

const traits = (...kinds: string[][]): Group[] => kinds.map((t) => ({ match: [{ traits: t }] }));
const one = (match: DeckCardMatch): Group[] => [{ match: [match] }];
const RED_WARRIORS = one({ cardClass: 'Warrior', testament: 'OT', brigades: ['red'] });
const ROYALTY_OF_JUDAH = traits(['king', 'judah'], ['queen', 'judah'], ['judean', 'queen']);

const PROTECTIONS: [Protection, ...string[]][] = [
  [{ contents: true }, 'City of Refuge', 'Goshen', 'Goshen ( C)', 'Goshen (Wa)', 'Kerith Ravine', 'The Name of the Lord'],
  [{ contents: true, only: 'Hero' }, 'House in Bethany'],
  [{ contents: true, only: 'Evil Character' }, 'Kingdoms of the World (D)', 'Kingdoms of the World (Wa)', 'Kingdoms of the World (Pi)'],
  [{ contents: true, fromOpponents: true }, 'Stronghold in the Desert', 'Tower of Thebez'],
  [{ fromOpponents: true }, 'Wall of Protection'],
  [{ your: true, fromOpponents: true, reach: 'battle' }, 'Wall of Protection (LoC)', 'Wall of Protection (Promo)'],
  [{ only: 'Hero' }, "Noah's Ark (Ark of Salvation)", 'Twelve Gates (RoJ)', 'Twelve Gates (RoJ AB)'],
  [{ who: traits(['greek']), only: 'Evil Character', fromOpponents: true }, 'Areopagus'],
  [{ who: traits(['greek']), only: 'Evil Character', fromTwoHeroes: true, reach: 'any' }, 'The Realm of Greece', 'The Realm of Greece [T2C AB]'],
  [{ who: ROYALTY_OF_JUDAH, only: 'Evil Character', fromOpponents: true }, 'Gates of Jerusalem'],
  [{ who: ROYALTY_OF_JUDAH, your: true }, 'Gates of Jerusalem (LoC)', 'Gates of Jerusalem (Promo)'],
  [{ who: traits(['king', 'israel'], ['israelite king']), only: 'Evil Character', fromOpponents: true }, 'Gates of Samaria'],
  [{ who: one({ human: true, books: ['Matthew', 'Mark', 'Luke', 'John'] }) }, "Herod's Temple (GoC)", "Herod's Temple [2022 - GoC P]"],
  [{ who: traits(['son of jacob']) }, "Joseph's House"],
  [{ who: traits(['egyptian']), only: 'Evil Character' }, "Pharaoh's Throne Room [IR]"],
  [{ who: traits(['tabernacle', 'priest'], ['wilderness']), only: 'Hero' }, 'The Courtyard'],
  [{ who: [{ meek: true }, ...one({ books: ['Ruth'] })], only: 'Hero' }, 'Threshing Floor (LoC)'],
  [{ who: one({ cardClass: 'Warrior', testament: 'OT' }), only: 'Hero', fromOpponents: true }, "David's Stronghold"],
  [{ who: RED_WARRIORS, fromOpponents: true }, 'Hebron'],
  [{ who: traits(['edomite']) }, "Esau's Land"],
  [{ who: traits(['canaanite']) }, 'Tower of Thebez [II]'],
  [{ who: one({ traits: ['prophet'], testament: 'OT' }), only: 'Hero', fromOpponents: true }, 'The Restored Land', 'The Restored Land [T2C AB]'],
  [{ who: traits(['musician'], ['involves music']), only: 'Hero' }, "Musicians' Chambers [RR2]"],
  [{ who: traits(['thessalonica']), only: 'Hero' }, 'Church of Thessalonica'],
  [{ who: one({ traits: ['animal'], testament: 'NT' }), fromOpponents: true }, 'Field of Corpses'],
];
export const FORTRESS_PROTECTIONS = new Map(PROTECTIONS.flatMap(([protection, ...names]) => names.map((name) => [name, protection] as const)));

/**
 * Is a card at work that may be negating the protection of `fortress`
 * ("Negate protect abilities")? Then the table does not know, and the players
 * decide. Not one that says which cards' it negates, unless those are Fortresses.
 */
function mayBeStopped(fortress: TableCard, cards: readonly TableCard[], table: Table, isNegated: (id: string) => boolean): boolean {
  return cards.some((c) => {
    if (c.faceDown || c.isMeek || isNegated(c.id) || !(c.zone === 'battle' || (!isCharacter(c.type) && atWork(c)))) return false;
    return sentencesOf(c.specialAbility).some((s) => {
      const [, lead, theirs, on] = /^(.*?)\bnegates? (?:all )?(?:the )?(?:evil |good )?(opponents?['’]s? |opponents['’] )?[^.]*?\bprotect\b(?:[^.]*? (on .*))?/i.exec(s) ?? [];
      if (lead === undefined || (theirs && c.ownerId === fortress.ownerId)) return false;
      if (on && !/\bfortress|\bother cards\b|\b(good|evil) cards\b/i.test(on)) return false;
      // Land of Chemosh: "While a Moabite is blocking".
      const blocking = /^while an? (\w+) is blocking,$/i.exec(lead.trim())?.[1];
      if (blocking) return table.battle.some((b) => /\bevil character\b/i.test(b.type) && inGroup(b, { match: [{ traits: [blocking] }] }) !== 'no');
      const conditions = lead.trim() ? readConditions(lead.trim()) : [];
      return !conditions || every(conditions.map((one) => holds(one, c, table))) !== 'no';
    });
  });
}

/** The Fortress that keeps `source` from choosing `target`, or from sending it home from the battle. */
export function protectingFortress(target: TableCard, source: TableCard, side: 'block' | 'attack', cards: readonly TableCard[], isNegated: (id: string) => boolean): TableCard | undefined {
  const table: Table = { battle: cards.filter((c) => c.zone === 'battle'), others: cards.filter((c) => c.zone !== 'battle') };
  return cards.find((f) => {
    const p = f.zone === 'territory' && !f.faceDown ? FORTRESS_PROTECTIONS.get(f.name) : undefined;
    if (!p || (p.only && p.only !== (side === 'block' ? 'Evil Character' : 'Hero'))) return false;
    if (p.reach !== 'any' && f.ownerId !== target.ownerId) return false;
    if (!p.reach && target.zone !== 'territory') return false;
    if ((p.your && target.borrowed) || (p.fromOpponents && f.ownerId === source.ownerId)) return false;
    if (p.contents && !liesOn(target, f)) return false;
    if (p.fromTwoHeroes && (/\bdominant\b/i.test(source.type) || table.battle.filter((c) => /\bhero\b/i.test(c.type)).length < 2)) return false;
    // Ehud and King Amaziah: "Wall of Protection has no effect."
    if (/^Wall of Protection/.test(f.name) && /\bWall of Protection\b/.test(source.specialAbility)) return false;
    return (!p.who || p.who.some((g) => inGroup(target, g) === 'yes'))
      && !noted(f) && !isNegated(f.id) && !mayBeStopped(f, cards, table, isNegated);
  });
}
