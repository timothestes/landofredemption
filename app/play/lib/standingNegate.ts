import { every, holds, readConditions, type Table } from './conditions';
import { battleEffectOf, negatesLostSoulsFromOutside } from './lostSouls';
import { massHits, type MassEffect } from './massNegate';
import type { LoggedAction, PreventHit } from './preventNext';
import { resistsPrevent } from './preventNext';
import { isLostSoul, sentencesOf, type Answer, type TableCard } from './tableCard';

/**
 * Cards that negate neutral cards or Lost Souls for as long as they lie on the
 * table, in a battle or not: "While you control a meek Hero, negate opponents'
 * neutral cards" (Enosh, Obed, Achim, James, Resurrection Revealer), All the
 * Curses, Kingdom of the Divine.
 *
 * REG 11.1: a territory class character's ability lasts until it leaves the
 * territory, and its "while" starts and stops it (Duration, Ongoing Effects).
 * So unlike a battle, the table as it is now says all there is to know, and
 * nothing is read from the log but what the players have overruled.
 *
 * Left out: Lost Souls that negate other Lost Souls ("Blind", "Mockers"), and a
 * condition or choice that cannot be read, which would leave question marks on
 * the table for the whole game.
 */

export interface StandingNegates {
  working: { card: TableCard; effect: MassEffect }[];
  hits: Map<string, PreventHit>;
}

const ON_TABLE = ['territory', 'land-of-bondage'];
const SHIELDS = { there: /negated|interrupted/i, comes: /negated|prevented/i };
const noted = (card: TableCard) => /^(negated|prevented|interrupted)$/i.test(card.notes.trim());

/**
 * What is left of `card`'s text for `source` to negate. "Contents cannot be
 * negated" is not about the card itself, and a text of nothing but "… cannot be
 * prevented" is a modifier, which a negate does not touch (REG 11.1, Modifiers).
 */
function targeted(card: TableCard, source: TableCard): TableCard {
  const sentences = sentencesOf(card.specialAbility).filter((s) => {
    const about = /^(.*?)\b(?:cannot|can't|may not) be (?:negated|interrupted|prevented)/i.exec(s)?.[1];
    if (about === undefined) return true;
    if (source.zone !== 'battle' && /\bby an? [\w ]+ in battle$/i.test(s)) return false;
    return /^(?:(?:if|while|unless) [^,]*, )?((this )?(card|(special )?ability) )?$/i.test(about);
  });
  const abilities = sentences.filter((s) => !/\b(cannot|can't|may not) be (negated|interrupted|prevented)/i.test(s) && !/^meek\b/i.test(s));
  return { ...card, specialAbility: abilities.length > 0 ? sentences.join('. ') : '' };
}

/** Something else on the table may be negating `card` where it lies: "Negate characters in territories". */
function mayBeNegated(card: TableCard, cards: readonly TableCard[], table: Table): boolean {
  return cards.some((c) => {
    if (c.id === card.id || !ON_TABLE.includes(c.zone) || c.faceDown || c.isMeek || noted(c)) return false;
    const stays = /\b(artifact|fortress|site|city|covenant|curse|lost soul)\b/i.test(c.type);
    if (!stays && !/\bterritory\b/i.test(c.cardClass ?? '')) return false;
    return sentencesOf(c.specialAbility).some((s) => {
      const found = /\b(?:negate|prevent)s? (?!(?:an?|the|that|up to)\b)(.*)$/i.exec(s);
      const what = found?.[1].replace(/evil characters|special abilit(y|ies)/gi, '').replace(/\(except [^)]*\)/gi, '') ?? '';
      if (!found || !/\b(characters|heroes|humans)\b/i.test(what)) return false;
      if (/\babilit/i.test(what) || /\b(battle|EE:|GE:)/i.test(what)) return false;
      if (/\bopponents?\b|\bother territories\b|\bthey control\b/i.test(what) && c.ownerId === card.ownerId) return false;
      // Only a half that is in use where it lies.
      const lead = s.slice(0, found.index);
      const label = sentencesOf(c.specialAbility).join('. ').split(s)[0].concat(lead).match(/\b[A-Z]+:/g)?.at(-1);
      if (stays && /^(EE|GE|HE|EC|HERO|STAR):$/.test(label ?? '')) return false;
      const when = battleEffectOf(c)?.conditions ?? readConditions(lead.replace(/^.*\b[A-Z]+: ?/, '').trim());
      // "While you are blocking with an Assyrian" is about a battle, not about where `card` lies.
      if (!when) return !/\b(block|battle|attack|rescu)/i.test(lead);
      return every(when.map((one) => holds(one, c, table))) !== 'no';
    });
  });
}

/** The cards on which the players pressed "Not negated": that sends the note the card already has. */
export function overruled(actions: readonly LoggedAction[]): Set<string> {
  const ids = new Set<string>();
  for (const { actionType, payload } of actions) {
    if (actionType !== 'SET_NOTE') continue;
    try {
      const { cardInstanceId, note, previousNote } = JSON.parse(payload);
      if (note === previousNote) ids.add(String(cardInstanceId));
    } catch {
      // Not a note this can read.
    }
  }
  return ids;
}

/** `inBattle`: what has landed on the cards in the battle, whose abilities may be gone. */
export function standingNegates(cards: readonly TableCard[], ruledOut: ReadonlySet<string> = new Set(), inBattle: ReadonlyMap<string, PreventHit> = new Map()): StandingNegates {
  const table: Table = { battle: cards.filter((c) => c.zone === 'battle'), others: cards.filter((c) => c.zone !== 'battle') };
  const sources = cards.flatMap((card) => {
    if (![...ON_TABLE, 'battle'].includes(card.zone) || isLostSoul(card) || noted(card)) return [];
    const effect = negatesLostSoulsFromOutside(card);
    if (!effect?.sure) return [];
    const landed = card.zone === 'battle' ? inBattle.get(card.id)?.result : undefined;
    const met = every((effect.conditions ?? []).map((c) => holds(c, card, table)));
    if (met === 'no' || landed === 'stopped') return [];
    const on: Answer = landed === 'maybe' || (card.zone !== 'battle' && mayBeNegated(card, cards, table)) ? 'maybe' : met;
    return [{ card, effect, on }];
  });
  if (sources.length === 0) return { working: [], hits: new Map() };

  const byId = new Map(cards.map((c) => [c.id, c]));
  // An Artifact that negates Lost Souls is a neutral card itself, so what lands
  // on a card depends on what lands on its source. `asking`: two that negate
  // each other are left to the players.
  const hitOn = (id: string, asking: readonly string[] = []): PreventHit | null => {
    const card = byId.get(id)!;
    if (!ON_TABLE.includes(card.zone) || card.faceDown || ruledOut.has(id)) return null;
    let best: PreventHit | null = null;
    for (const { card: source, effect, on } of sources) {
      if (source.id === id) continue;
      const target = targeted(card, source);
      const lands = massHits(target, effect, source, table);
      if (lands === 'no') continue;
      const own = asking.includes(source.id) ? 'maybe' : hitOn(source.id, [...asking, id])?.result;
      if (own === 'stopped') continue;
      // Which of the two was there first is not looked up, so a card saved
      // only from what comes before it, or after it, is in doubt.
      const resists = [resistsPrevent(target, source, SHIELDS.there, table), resistsPrevent(target, source, SHIELDS.comes, table)];
      if (resists.every((r) => r === 'yes')) continue;
      const sure = lands === 'yes' && on === 'yes' && own !== 'maybe' && resists.every((r) => r === 'no');
      if (!best || (sure && best.result === 'maybe')) best = { result: sure ? 'stopped' : 'maybe', word: 'NEGATED', actionId: 'standing', by: source.id };
    }
    return best;
  };

  const hits = new Map<string, PreventHit>();
  for (const { id } of cards) {
    const hit = hitOn(id);
    if (hit) hits.set(id, hit);
  }
  return {
    working: sources.filter((s) => hits.get(s.card.id)?.result !== 'stopped')
      .map(({ card, effect, on }) => ({ card, effect: on === 'yes' && !hits.has(card.id) ? effect : { ...effect, sure: false } })),
    hits,
  };
}
