import { noteStampWord } from '@/app/shared/utils/negatedStamp';
import { findCard } from '@/lib/cards/lookup';
import { every, holds, type Table } from './conditions';
import { battleEffectOf, negatesLostSouls, negatesLostSoulsFromOutside, negatesPlaces } from './lostSouls';
import { isPlace, isPlaceKind, massEffectsOf, massHits, territoryEffectsOf, type MassEffect } from './massNegate';
import type { LoggedAction } from './preventNext';
import { isCharacter, isEnhancement, isLostSoul, isNeutral, sentencesOf, type TableCard } from './tableCard';

/**
 * Cards that negate others for as long as they lie on the table, in a battle or
 * not: "While you control a meek Hero, negate opponents' neutral cards" (Enosh),
 * "Negate characters in territories" (Mary of Bethany), "Negate characters" (an
 * active Artifact), "Pigs". And which of them are working, when they negate each
 * other.
 *
 * REG 11.1: an ability that is already active prevents the one that comes after
 * it, and what is prevented cannot negate back. So of two that negate each
 * other, the one that was active first wins, for as long as it lasts. An
 * ongoing ability returns as soon as nothing negates it (Duration).
 *
 * Left out: a condition or choice that cannot be read.
 */

/** Where a card works from outside the battle. */
export const OUTSIDE = ['territory', 'land-of-bondage'];
export const noted = (card: TableCard) => noteStampWord(card.notes) !== null;

export interface Standing { card: TableCard; effect: MassEffect }

/** It reaches cards that stay outside the battle, and none in it. */
export const hitsNeutral = (effect: MassEffect) => ['lost soul', 'neutral'].includes(effect.targets[0].kind) || isPlaceKind(effect.targets[0].kind);

/** What `card` does from a Territory or a Land of Bondage, as printed. Whether it lies there is for `atWork`. */
export function standingEffects(card: TableCard): MassEffect[] {
  const key = [card.name, card.type, card.cardClass, card.specialAbility].join('|');
  // The whole game is played through again after each move, so each text is read once.
  if (!read.has(key)) read.set(key, readStanding(card));
  return read.get(key)!;
}
const read = new Map<string, MassEffect[]>();

function readStanding(card: TableCard): MassEffect[] {
  const onNeutral = negatesLostSoulsFromOutside({ ...card, faceDown: false, isMeek: false });
  const effects = onNeutral ? [onNeutral] : [];
  if (isLostSoul(card)) {
    const onBattle = battleEffectOf({ ...card, faceDown: false, isMeek: false });
    return [...effects, ...(onBattle ? [onBattle] : []), ...territoryEffectsOf(card.specialAbility)];
  }
  const text = textInTerritory(card);
  if (text === null) return effects;
  // Only a card that is not a character reaches into the battle from a Territory.
  const onPlaces = negatesPlaces(text);
  if (onPlaces && !onPlaces.ifBlocking) effects.push(onPlaces);
  const plain = isCharacter(card.type) ? [] : massEffectsOf(text).filter((e) => !e.ifBlocking);
  return [...effects, ...[...territoryEffectsOf(text), ...plain].filter((e) => e.sure && [...e.targets, ...e.except].every((t) => t.sure))];
}

const STAYS = /\b(artifact|fortress|site|city|covenant|curse)\b/i;

/** The part of `card`'s text that works in a Territory; null when none does. */
export function textInTerritory(card: TableCard): string | null {
  const stays = STAYS.test(card.type);
  // Banner of Truth, placed in a Territory: "It remains active until discarded".
  if (!stays && !/\bremains active\b/i.test(card.specialAbility) && !/\bterritory\b/i.test(card.cardClass ?? findCard(card.name)?.class ?? '')) return null;
  const text = card.specialAbility.replace(/STAR:.*?(?= \/ |\b[A-Z]{2,}:|$)/g, '');
  if (!stays || !/\b[A-Z]+:/.test(text)) return text;
  return /\b(?:ART|A|FORTRESS|FORT|F):\s*(.*?)(?=\s\/\s|\b[A-Z]+:|$)/.exec(text)?.[1] ?? null;
}

/** Is `card` lying where it works, face up and with its ability? */
export const atWork = (card: TableCard) => !card.faceDown && !card.isMeek
  && (isCharacter(card.type) ? card.zone === 'territory' : OUTSIDE.includes(card.zone));

/** "Place on a Hero: …", "Place in territory: …": an Enhancement whose ability works for as long as it lies there. */
const PLACED = /\bplace this (?:(?:card|enhancement) )?(?:on|in)\b|(?:^|[.:,)] |\byou may )place (?:on\b(?! top)|in (?:[\w'’]+ ){0,2}territor)/i;
/** "Place on a human: Convert human to …" has done all it does. */
const PLACED_AND_DONE = /\bplace (?:this card )?on [^.:]*(?:: (?:convert|take)\b| and convert\b)[^.]*\.?\s*$/i;

/**
 * Does `effect` reach a card that lies outside the battle? Neutral cards, Fortresses,
 * placed Enhancements and territory class characters: no other has an ability there.
 */
export function reachesOutside(effect: MassEffect, card: TableCard): boolean {
  if (card.faceDown || !OUTSIDE.includes(card.zone) || effect.place === 'battle') return false;
  if (isPlaceKind(effect.targets[0].kind)) return effect.targets.some((t) => isPlaceKind(t.kind) && isPlace(card, t.kind) !== 'no');
  if (hitsNeutral(effect)) return isNeutral(card) !== 'no';
  // "Negate cards" is all of them; "evil cards" is no neutral card.
  if (isNeutral(card) !== 'no') return effect.place !== 'territories' && effect.targets.some((t) => t.kind === 'card' && !t.color);
  if (isEnhancement(card.type) && !isCharacter(card.type)) return PLACED.test(card.specialAbility) && !PLACED_AND_DONE.test(card.specialAbility);
  // One that may lie there as a character too is the same colour either way.
  if (/\b(fortress|city)\b/i.test(card.type) && effect.targets.some((t) => t.kind === 'card')) return card.zone === 'territory';
  if (standingEffects(card).length > 0) return card.zone === 'territory' && isCharacter(card.type);
  // Not one that may lie there as a Fortress.
  return card.zone === 'territory' && isCharacter(card.type) && !STAYS.test(card.type) && (textInTerritory(card) ?? '').trim() !== '';
}

/**
 * Possessing Spirit, now on the other player's side: it was played on its own
 * side, and that is where it had to get past what was already negating
 * (Discord, March 19, 2025).
 */
export const placedAcross = (card: TableCard) => !!card.borrowed && isCharacter(card.type) && /\byou may place this card on\b/i.test(card.specialAbility);

/**
 * Has a character, once it lies in a Territory, nothing left to do there
 * ("If played from hand, …")? Then there is nothing for a negate that comes
 * later to undo; one that was there first stops it as it is played.
 */
export function onlyAsPlayed(card: TableCard): boolean {
  const text = (textInTerritory(card) ?? '').replace(/^\(star\).*?(?=\((?:hero|ec)\))/i, '').replace(/ GE: .*$/, '');
  return sentencesOf(text).every((s) => ONCE.test(s.replace(/^(?:\((?:hero|ec)\)|(?:HERO|EC):) /i, '')));
}
const ONCE = /^(?:if (?:played from hand|blocking)|you may take|cannot be (?:negated|prevented|interrupted))\b/i;

/**
 * What is left of `card`'s text for `source` to negate. "Contents cannot be
 * negated" is not about the card itself, and a text of nothing but "… cannot be
 * prevented" is a modifier, which a negate does not touch (REG 11.1, Modifiers).
 */
export function targeted(card: TableCard, source: TableCard): TableCard {
  const sentences = sentencesOf(card.specialAbility).filter((s) => {
    const about = /^(.*?)\b(?:cannot|can't|may not) be (?:negated|interrupted|prevented)/i.exec(s)?.[1];
    if (about === undefined) return true;
    if (source.zone !== 'battle' && /\bby an? [\w ]+ in battle$/i.test(s)) return false;
    if (card.zone !== 'battle' && /^cannot be \w+ in battle$/i.test(s)) return false;
    return /^(?:(?:if|while|unless) [^,]*, )?((this )?(card|(special )?ability) )?$/i.test(about);
  });
  const abilities = sentences.filter((s) => !/\b(cannot|can't|may not) be (negated|interrupted|prevented)/i.test(s) && !/^meek\b/i.test(s));
  return { ...card, specialAbility: abilities.length > 0 ? sentences.join('. ') : '' };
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

/** "Cannot be negated": does `target` shrug `source` off? `wasThere`: the target was active first. `atPlay`: the table when the target was played. */
export type Resists = (target: TableCard, source: TableCard, wasThere: boolean, table: Table, atPlay: Table) => boolean;

/** The table after one action of the game; `phase` counts the phases. */
export interface Moment { cards: readonly TableCard[]; phase: number }

/**
 * Plays the game so far through again, and says which standing effects are
 * working at the end of it (`on`, the oldest first) and which cards slipped
 * under one while it was itself negated (`slips`). As ruled on Discord:
 * - One that is active keeps those it negates from starting. One that nothing
 *   holds back starts, and negates those that were there before it.
 * - A territory class character stops for a moment on its way into battle, and
 *   what it held back returns first ("blink", January 16, 2025). On its way
 *   home it does not.
 * - One that comes back in a later phase than it was negated in only prevents:
 *   what became active in the meantime stays (April 20, 2025). One whose
 *   "while" comes true again starts afresh (October 19, 2025).
 */
export function replay(moments: readonly Moment[], all: readonly Standing[], resists: Resists, ruledOut: ReadonlySet<string>) {
  let on: Standing[] = [];
  let before: Standing[] = [];
  let was = new Map<string, TableCard>();
  const slips = new Map<Standing, Set<string>>();
  const heldSince = new Map<Standing, number>();
  const playedAt = new Map<string, Table>();
  const fromBattle = new Set<string>();
  for (const { cards, phase } of moments) {
    const now = new Map(cards.map((c) => [c.id, c]));
    const table: Table = { battle: cards.filter((c) => c.zone === 'battle'), others: cards.filter((c) => c.zone !== 'battle') };
    const changed = (id: string) => was.get(id) !== now.get(id) && (was.get(id)?.zone !== now.get(id)?.zone || was.get(id)?.faceDown !== now.get(id)?.faceDown || was.get(id)?.isMeek !== now.get(id)?.isMeek);
    // A card is played as it comes into play, and again as it goes into battle and comes back.
    for (const c of cards) {
      if (!changed(c.id)) continue;
      playedAt.set(c.id, table);
      if (was.get(c.id)?.zone === 'battle') fromBattle.add(c.id);
      else fromBattle.delete(c.id);
    }
    const present = all.filter(({ card, effect }) => {
      const c = now.get(card.id)!;
      const works = atWork(c) ? standingEffects(card).length > 0 : c.zone === 'battle' && !c.faceDown && !c.isMeek && !isLostSoul(c);
      return works && every((effect.conditions ?? []).map((one) => holds(one, c, table))) === 'yes';
    });
    const stops = (by: Standing, id: string, wasThere: boolean) => {
      const [source, card] = [now.get(by.card.id)!, now.get(id)!];
      if (source.id === id || ruledOut.has(id) || slips.get(by)?.has(id)) return false;
      const inBattle = card.zone === 'battle' && !hitsNeutral(by.effect) && by.effect.place !== 'territories';
      if (!inBattle && !reachesOutside(by.effect, card)) return false;
      const target = targeted(card, source);
      return massHits(target, by.effect, source, table) === 'yes' && !resists(target, source, wasThere, table, playedAt.get(id) ?? table);
    };
    // What the players stamped "Negated" is held back like any other.
    const stamped = (id: string) => noted(now.get(id)!);
    const blinks = (s: Standing) => was.get(s.card.id)?.zone === 'territory' && now.get(s.card.id)!.zone === 'battle';
    on = on.filter((s) => present.includes(s) && !blinks(s) && !stamped(s.card.id));
    for (const [s, under] of slips) {
      if (!present.includes(s)) slips.delete(s);
      else for (const id of under) if (changed(id)) under.delete(id);
    }
    for (const by of [...on]) if (on.includes(by)) on = on.filter((s) => !stops(by, s.card.id, true));
    // Three that negate each other in a ring never settle, so this has an end.
    for (let tries = present.length ** 2; tries > 0; tries--) {
      const next = present.find((s) => !on.includes(s) && !stamped(s.card.id) && !on.some((by) => stops(by, s.card.id, false)));
      if (!next) break;
      const returns = before.includes(next) && !blinks(next) && (heldSince.get(next) ?? phase) < phase;
      slips.set(next, new Set(returns ? cards.filter((c) => !changed(c.id) && !stamped(c.id) && !on.some((by) => stops(by, c.id, true))).map((c) => c.id) : []));
      on = [...on.filter((s) => !stops(next, s.card.id, true)), next];
    }
    // What another one negates has to get past this one too when it comes back.
    for (const under of slips.values()) for (const id of under) if (stamped(id) || on.some((by) => stops(by, id, true))) under.delete(id);
    for (const s of present) {
      if (on.includes(s)) heldSince.delete(s);
      else if (!heldSince.has(s)) heldSince.set(s, phase);
    }
    before = present;
    was = now;
  }
  return { on, slips, playedAt, fromBattle };
}

/** An ability that is only instant is lost for good when it was prevented; any other comes back (REG 11.1, Ability). */
export function comesBack(card: TableCard): boolean {
  return /\b(while|during|each|after battle|once per|at any time|first strike|protect|immune|ignore|repel|restrict|copy|hand size|regardless)\b/i.test(card.specialAbility)
    || /\bif (an?|any|your|opponents?)\b[^,.]*\b(uses?|plays?|draws?|enters?|is|are)\b/i.test(card.specialAbility)
    || massEffectsOf(card.specialAbility).length > 0 || negatesLostSouls(card.specialAbility) !== null
    || /\bprevents? the next\b/i.test(card.specialAbility);
}
