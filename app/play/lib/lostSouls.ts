import { findCard } from '@/lib/cards/lookup';
import { readConditions } from './conditions';
import { massEffectsOf, type MassEffect } from './massNegate';
import { isLostSoul, sentencesOf, type TableCard } from './tableCard';

/**
 * The Lost Souls that work on the battle from the Land of Bondage, and the
 * cards that switch them off by negating Lost Souls:
 * - "Pigs": Negate N.T. humans in battle. "Accusers": the same for O.T. humans.
 * - "Salty": While no Evil Character is in battle, prevent Enhancements.
 * - "Punisher": Negate Heroes of all opponents who have more than 3 good brigades in play.
 *
 * REG 11.1, Duration: a Lost Soul's ability lasts until it leaves where it was
 * played, so it is there before a character comes into battle. That makes it a
 * prevent to that character, and "cannot be prevented" is enough to resist it.
 */

const PUNISHER = /^Negate (?:Heroes of all opponents who have|Hero special abilities of any opponent with) more than (?:3|three) good brigades in play$/i;

/** What one of those four does in the battle, or null. The other mass effects on Lost Souls are not followed. */
export function battleEffectOf(soul: TableCard): MassEffect | null {
  if (!isLostSoul(soul) || soul.faceDown || soul.isMeek) return null;
  if (sentencesOf(soul.specialAbility).some((s) => PUNISHER.test(s))) {
    return {
      verb: 'negate', targets: [{ kind: 'hero', byOpponent: true, sure: true }], except: [], exceptBand: false, ifBlocking: false,
      conditions: [{ kind: 'goodBrigades', min: 4, lasting: true }], whileThere: true, sure: true, label: 'opponent’s Heroes',
    };
  }
  return massEffectsOf(soul.specialAbility).find(({ verb, targets: [target, ...more] }) => more.length === 0 && (verb === 'negate'
    ? target.kind === 'character' && target.match?.human
    : target.kind === 'enhancement' && !target.color)) ?? null;
}

/** "“Pigs”" for 'Lost Soul "Pigs" [Luke 15:16 - RR2]', any other card by its name without the set. */
export function shortName(name: string): string {
  const nickname = /^Lost Soul "([^"]+)"/.exec(name)?.[1];
  return nickname ? `“${nickname}”` : name.replace(/\s*[([][^)\]]*[)\]]/g, '').trim();
}

/** "Negate Lost Souls", "Negate Evil Characters and N.T. Lost Souls": what of it hits a Lost Soul, or null. */
export function negatesLostSouls(ability: string): MassEffect | null {
  for (const sentence of sentencesOf(ability)) {
    const found = /\bnegates? (?!(?:an?|and|the|up to)\b)(.*)$/i.exec(sentence);
    const except = found && /\(except ([^)]*)\)/i.exec(found[1])?.[1];
    const souls = /(?:\b(OT|NT) )?\bLost Souls?\b/i.exec(found?.[1].replace(/\(except [^)]*\)/gi, '') ?? '');
    if (!found || !souls) continue;
    const lead = sentence.slice(0, found.index).trim()
      .replace(/^\/? ?[A-Z]+: ?/, '')
      .replace(/^Place in territory: ?/i, '')
      // Another ability in the same sentence.
      .replace(/^(?!if |while |place )[^,:]* and$/i, '');
    const conditions = lead && !/^while in battle,$/i.test(lead) ? readConditions(lead) : [];
    const book = /^(\w+) Lost Souls/i.exec(except ?? '')?.[1];
    return {
      verb: 'negate',
      targets: [{ kind: 'lost soul', sure: true, ...(souls[1] && { match: { testament: souls[1] as 'OT' | 'NT' } }) }],
      except: book ? [{ kind: 'lost soul', sure: true, match: { books: [book] } }] : [],
      exceptBand: false,
      ifBlocking: false,
      ...(conditions?.length && { conditions }),
      whileThere: /\bwhile\b/i.test(lead),
      sure: conditions !== null,
      label: 'Lost Souls',
    };
  }
  return null;
}

/**
 * What a card outside the battle does to Lost Souls: another Lost Soul, an
 * active Artifact, a Fortress, a Site, a card placed in a Territory, or a
 * territory class character.
 */
export function negatesLostSoulsFromOutside(card: TableCard): MassEffect | null {
  if (card.faceDown || card.isMeek) return null;
  if (isLostSoul(card)) return negatesLostSouls(card.specialAbility);
  const stays = /\b(artifact|fortress|site|city|covenant|curse|dominant)\b/i.test(card.type);
  if (!stays && !/\bterritory\b/i.test(card.cardClass ?? findCard(card.name)?.class ?? '')) return null;
  // Of a card in two parts, the one that works from a Territory.
  const labelled = /\b[A-Z]+:/.test(card.specialAbility.replace(/STAR:/g, ''));
  const text = stays && labelled ? /\b(?:ART|A|FORTRESS|FORT|F):\s*(.*?)(?=\s\/\s|\b[A-Z]+:|$)/.exec(card.specialAbility)?.[1] ?? '' : card.specialAbility;
  const effect = negatesLostSouls(text);
  // An Evil Character/Fortress lies in a Territory as either.
  return effect && /character|hero/i.test(card.type) && stays ? { ...effect, sure: false } : effect;
}
