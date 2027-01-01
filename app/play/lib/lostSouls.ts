import { findCard } from '@/lib/cards/lookup';
import { readConditions } from './conditions';
import { conditionsOfOption, labelOf, LEAVES, massEffectsOf, type MassEffect, type Place, type Target } from './massNegate';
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

/** "“Pigs”" for 'Lost Soul "Pigs" [Luke 15:16 - RR2]', any other card by its name without the set or its other side. */
export function shortName(name: string): string {
  const nickname = /^Lost Soul "([^"]+)"/.exec(name)?.[1];
  return nickname ? `“${nickname}”` : name.replace(/ \/ .*$/, '').replace(/\s*[([][^)\]]*[)\]]/g, '').trim();
}

/** "Negate opponents' neutral cards", "Negate evil and neutral cards in opponent's territory". */
const NEUTRAL = /\b(opponents?['’]?s?['’]? (?:evil and )?)?neutral cards\b(?: in (opponent))?/i;

/**
 * "Negate Lost Souls", "Negate Evil Characters and N.T. Lost Souls", "Negate
 * neutral cards": what of it hits a Lost Soul, or null. Neutral cards are Lost
 * Souls, Sites and Artifacts.
 */
export function negatesLostSouls(ability: string): MassEffect | null {
  for (const sentence of sentencesOf(ability)) {
    const found = /\bnegates? (?!(?:an?|and|the|up to)\b)(.*)$/i.exec(sentence);
    const except = found && /\(except ([^)]*)\)/i.exec(found[1])?.[1];
    const what = found?.[1].replace(/\(except [^)]*\)/gi, '') ?? '';
    const souls = /(?:\b(OT|NT) )?\bLost Souls?\b/i.exec(what);
    const neutral = NEUTRAL.exec(what);
    if (!found || !(souls || neutral)) continue;
    const lead = sentence.slice(0, found.index).trim()
      .replace(/^\/? ?[A-Z]+: ?/, '')
      .replace(/^Place in territory: ?/i, '')
      // Another ability in the same sentence.
      .replace(/^(?!if |while |place )[^,:]* and$/i, '');
    const option = conditionsOfOption(lead);
    const conditions = option ?? (lead && !/^while in battle,$/i.test(lead) ? readConditions(lead) : []);
    const book = /^(\w+) (?:Lost Souls|cards)/i.exec(except ?? '')?.[1];
    const kind = neutral ? 'neutral' : 'lost soul';
    const byOpponent = !!(neutral?.[1] || neutral?.[2]);
    const testament = neutral ? undefined : souls?.[1] as 'OT' | 'NT' | undefined;
    return {
      verb: 'negate',
      targets: [{ kind, sure: true, ...(byOpponent && { byOpponent }), ...(testament && { match: { testament } }) }],
      except: book ? [{ kind, sure: true, match: { books: [book] } }] : [],
      exceptBand: false,
      ifBlocking: false,
      ...(conditions?.length && { conditions }),
      whileThere: LEAVES.test(lead),
      sure: conditions !== null && !option,
      ...(option && { optional: true as const }),
      label: [byOpponent && 'opponent’s', testament, neutral ? 'neutral cards' : 'Lost Souls', book && `(except ${book})`].filter(Boolean).join(' '),
    };
  }
  return null;
}

const PLACE = /^(?:all )?(opponents?['’]?s?['’]? )?(good |evil )?(OT |NT )?(artifact|site|fortress|covenant|curse)(?:e?s)$/i;

/**
 * "Negate Sites", "Negate special abilities on Artifacts and Characters": what
 * of it hits cards that stay on the table, or null. Only what is certain: a
 * part that cannot be read is left out, a condition that cannot be read leaves
 * out everything.
 */
export function negatesPlaces(ability: string): MassEffect | null {
  for (const sentence of sentencesOf(ability)) {
    const found = /\bnegates? (.*)$/i.exec(sentence);
    if (!found) continue;
    const excepted = /\(except ([^)]*)\)/i.exec(found[1])?.[1];
    const what = found[1].replace(/\(except [^)]*\)/i, '').replace(/,? except .*$/i, '').replace(/ this turn$/i, '')
      .replace(/^(?:all )?(?:the )?special abilities on /i, '').replace(/\s+/g, ' ').trim();
    // "protect abilities on Fortresses", "its owner's good Fortresses and Covenants"
    if (/^and\b|\babilit|\b(your|owner['’]s|that|those)\b/i.test(what)) continue;
    const targets = what.split(/, and |, | and /).flatMap((part): Target[] => {
      const [, theirs, color, testament, kind] = PLACE.exec(part.trim()) ?? [];
      return !kind ? [] : [{
        kind: kind.toLowerCase() as Place, sure: true,
        ...(theirs && { byOpponent: true }),
        ...(color && { color: color.trim().toLowerCase() as 'good' | 'evil' }),
        ...(testament && { match: { testament: testament.trim().toUpperCase() as 'OT' | 'NT' } }),
      }];
    });
    if (targets.length === 0) continue;
    const spared = /^(.*) (artifact|site|fortress|covenant|curse)(?:e?s)$/i.exec(excepted ?? '');
    const book = spared && /^[A-Z]\w+$/.test(spared[1]) ? spared[1] : null;
    if (spared && !book) return null;
    const lead = sentence.slice(0, found.index).trim().replace(/^\/? ?[A-Z]+: ?/, '');
    const ifBlocking = /^(if|while) blocking,$/i.test(lead);
    const conditions = lead && !ifBlocking && !/^while in battle,$/i.test(lead) ? readConditions(lead) : [];
    if (!conditions) return null;
    return {
      verb: 'negate', targets,
      except: book ? [{ kind: spared![2].toLowerCase() as Place, sure: true, match: { books: [book] } }] : [],
      exceptBand: false, ifBlocking,
      ...(conditions.length > 0 && { conditions }),
      whileThere: LEAVES.test(lead), sure: true, label: labelOf(what, targets),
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
