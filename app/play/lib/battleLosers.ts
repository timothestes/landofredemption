import type { BattleSeat, SideTotals } from './battleMath';
import { inGroup, readGroup } from './conditions';
import { textInTerritory } from './standingNegate';
import { isCharacter, sentencesOf, type TableCard } from './tableCard';

/**
 * Who is discarded when a battle ends: the characters beaten by the numbers,
 * on both sides (REG, Battle Resolution). Where the table cannot tell, it asks:
 * a character that may be protected from what it fought, first strike in a
 * mutual destruction, an unknown X, or numbers that do not agree with the
 * button that was pressed. Nobody is asked about a side that did not lose.
 */

/** `seat`: the side it fights for, whoever owns it. */
export interface Fighter { card: TableCard; seat: BattleSeat }

export interface LoserQuestion { ids: string[]; text: string }

export interface Losers { discard: string[]; ask: LoserQuestion[] }

/** What a card can be protected from without being safe from a character's strength (REG, Immune and Protect). */
const NOT_STRENGTH = /\b(abilit|rescue|captur|conver|discard|withdraw|band|shuffle|search|look|reveal|harm|negative effect|side battle|remov|decrease|reduced|poison|disease|bounce|reserve|banish|topdeck|underdeck|set-aside|return|heal|being|fighting|dominant|enhancement|artifact|the next|the first)/i;
const ANYONE = /^(?:(?:an? |all |other |any )?(?:opponents?|opponents?'s?|players?|opposing|other)\b.*|(?:all |other )?(?:cards?|characters?))$/i;
const clean = (text: string) => text.replace(/’/g, "'").replace(/^(?:all|your|any|other|an?|the|holder's) /i, '').trim();

/** Is one of `foes` something that "from …" names? */
function fromFoe(from: string, foes: TableCard[]): boolean {
  const until = from.replace(/’/g, "'").replace(/ (?:unless|while|until|this turn|during|for|except|if|and you may)\b.*$/i, '').replace(/\(.*$/, '');
  // "from discard, conversion and capture abilities on evil cards" is all about abilities.
  if (/\babilit/i.test(until)) return false;
  return until.split(/, (?:and |or )?| and | or | & /).some((part) => {
    if (part.trim() === '' || NOT_STRENGTH.test(part)) return false;
    const lone = /\blone\b/i.test(part);
    if (lone && foes.length !== 1) return false;
    const kind = clean(part.replace(/\blone /i, ''));
    if (ANYONE.test(kind)) return true;
    const group = readGroup(kind);
    return !group || foes.some((f) => inGroup(f, group) !== 'no');
  });
}

/** Is `fighter` what "Protect …" on `source` names? */
function names(object: string, source: TableCard, fighter: TableCard): boolean {
  // Characters in a battle are in no territory.
  if (/\b(in|not in) (your |a |all |opponents?'? )?(territor|set-aside|battle|play and set-aside|discard)|\bhere$|\bout of play\b/i.test(object) && !/^\S.*(?<!not) in battle$/i.test(object)) return false;
  return object.split(/, (?:and |or )?| and | or /).some((part) => {
    const what = clean(part);
    if (/\b(lost souls?|sites?|fortress(es)?|artifacts?|covenants?|curses?|enhancements?|weapons?|hands?|decks?|reserves?|piles?|contents|neutral cards|captured)\b/i.test(what)) return false;
    if (/^(this|it|him|her|itself|himself)\b/i.test(what) || what === '' || source.name.toLowerCase().startsWith(what.toLowerCase())) return isCharacter(source.type) ? source.id === fighter.id : !/^this card/i.test(what);
    // "Hero ignores …": the one who has or uses the card.
    if (/^(selected |that |chosen |human )*(hero|evil character|character|demon|bearer)$/i.test(what)) return isCharacter(source.type) && !/^(selected|that|chosen)/i.test(what) ? source.id === fighter.id : true;
    const group = readGroup(what);
    return !group || inGroup(fighter, group) !== 'no';
  });
}

/** Does `text` on `source` keep `fighter` safe from the strength of `foes`, as far as one can tell? */
function shields(text: string, source: TableCard, fighter: TableCard, foes: TableCard[]): boolean {
  return sentencesOf(text).some((raw) => {
    const sentence = raw.replace(/^[A-Z]{2,}: ?/, '');
    if (/\b(regardless of|negate|prevent|interrupt) [^,]*\b(protect|immun|ignor)/i.test(sentence)) return false;
    const lead = /^(?:if|while|when|during|after|on)\b[^,]*, /i;
    const plain = sentence.replace(lead, '');
    const protect = /\bprotect (.*?) from (.*)$/i.exec(plain);
    if (protect) return names(protect[1], source, fighter) && fromFoe(protect[2], foes);
    const immune = /^(.*?)\s*(?:\b(?:is|are|and is|becomes?|while) )?\b(?:immune to|protected from|ignores?) (.*)$/i.exec(plain);
    return !!immune && names(immune[1].replace(/ (?:is|are)$/, ''), source, fighter) && fromFoe(immune[2], foes);
  });
}

/** "ignore": a character that is ignored has not been beaten by the one that ignores it. */
const ignored = (text: string, source: TableCard, fighter: TableCard) => sentencesOf(text).some((sentence) => {
  const found = /\bignores? (.*)$/i.exec(sentence);
  if (!found || /\bnegate\b/i.test(sentence)) return false;
  return source.id !== fighter.id && fromFoe(found[1], [fighter]);
});

/**
 * `won`: the attacker won (Win Battle, or Battle Lost). Otherwise the battle
 * just ended (End Battle).
 */
export function losersOf({ won, attacker, fighters, totals, cards, isNegated }: {
  won: boolean;
  attacker: BattleSeat;
  fighters: readonly Fighter[];
  totals: Record<BattleSeat, SideTotals>;
  /** Every card on the table. */
  cards: readonly TableCard[];
  isNegated: (id: string) => boolean;
}): Losers {
  const defender: BattleSeat = attacker === '0' ? '1' : '0';
  const sideOf = (seat: BattleSeat) => fighters.filter((f) => f.seat === seat).map((f) => f.card);
  const none: Losers = { discard: [], ask: [] };
  if (sideOf(attacker).length === 0 || sideOf(defender).length === 0) return none;

  const texts = cards.flatMap((source) => {
    if (source.faceDown || source.isMeek || isNegated(source.id)) return [];
    const text = source.zone === 'battle' ? source.specialAbility : source.zone === 'territory' ? textInTerritory(source) : null;
    return text ? [{ source, text }] : [];
  });
  const unknown = totals[attacker].hasUnknown || totals[defender].hasUnknown;
  const beaten = (seat: BattleSeat) => totals[seat === attacker ? defender : attacker].str >= totals[seat].tgh;
  const mutual = beaten(attacker) && beaten(defender);

  const judge = (seat: BattleSeat): Losers => {
    const side = sideOf(seat);
    const foes = sideOf(seat === attacker ? defender : attacker);
    const lostByButton = won && seat === defender;
    const everyone = (): Losers => ({ discard: [], ask: [{ ids: side.map((c) => c.id), text: whose(side) }] });
    // End Battle says that the attacker did not win.
    if (!won && seat === defender && (unknown || !beaten(seat))) return none;
    if (unknown) return everyone();
    if (!beaten(seat)) return lostByButton ? everyone() : none;
    const doubtful = side.filter((c) => texts.some(({ source, text }) => shields(text, source, c, foes)
      || (source.zone === 'battle' && ignored(text, source, c))
      || (mutual && source.zone === 'battle' && /\bfirst strike\b/i.test(text) && (isCharacter(source.type) ? source.id === c.id : source.ownerId === c.ownerId))));
    if (!won && seat === defender) return doubtful.length > 0 ? none : everyone();
    return {
      discard: side.filter((c) => !doubtful.includes(c)).map((c) => c.id),
      ask: doubtful.map((c) => ({ ids: [c.id], text: whose([c]) })),
    };
  };
  const [theirs, ours] = [judge(defender), judge(attacker)];
  return { discard: [...theirs.discard, ...ours.discard], ask: [...theirs.ask, ...ours.ask] };
}

/** One character has a gold edge, so it needs no name. */
function whose(side: TableCard[]): string {
  if (side.length === 1) return 'Was this character defeated?';
  const heroes = side.every((c) => /\bhero\b/i.test(c.type) && !/evil character/i.test(c.type));
  const evil = side.every((c) => /evil character/i.test(c.type) && !/\bhero\b/i.test(c.type));
  return `Were the ${heroes ? 'Heroes' : evil ? 'Evil Characters' : 'characters'} defeated?`;
}
