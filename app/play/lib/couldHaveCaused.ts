// Which log entries a negated card could have caused, going by its ability.
//
// After a card comes into play the log fills with things it had no part in:
// the next Enhancement, the Dominant that is negating it. The Negate prompt
// leads with the entries the card's own text has words for: for "Shuffle an
// Evil Character", an Evil Character that was shuffled.

import { isCharacterCard } from '@/lib/cards/cardAbilities';
import { currentPhase, type LoggedAction } from '@/spacetimedb/src/negate';
import { isPlayed, read, type CardRow } from './drawCause';

type Logged = LoggedAction & { playerId: bigint };
export type OwnedCardRow = CardRow & { ownerId: bigint; notes?: string };

const DRAW = /\bdraws?\b(?! (?:pile|abilit|phase))/i;
/** "Play" as something the card does, not "in play". */
const PLAY = /(?<!\b(?:in|into|from|of) )\bplay\b(?! abilit)|\b(?:put|place|add|activate|equip|give|exchange)\b/i;
const BRING_CHARACTER = /\b(?:bands?|present|choose|join|resurrect|enter)\b/i;
const MOVE_IN_PLAY = /\b(?:withdraw|return|bounce|take|capture|release|search|convert|rescue|set aside)\b/i;
/** From one Territory to the other. A band does not do that. */
const TAKE = /\b(?:take|capture|convert|give|exchange|return)\b/i;
const OTHER_PLAYER = /\b(?:opponents?|players?|owners?)\b/i;

const TO_ZONE: Record<string, RegExp> = {
  hand: /\b(?:take|search|draw|hand|look|reveal|return|bounce|add|put|exchange)\b/i,
  discard: /\b(?:discards?|discarded|remove|toss|exchange|destroyed)\b/i,
  banish: /\b(?:banish|remove)\b/i,
  reserve: /\b(?:reserve|exchange)\b/i,
  'land-of-redemption': /\b(?:rescue|surrender|redeem)/i,
  deck: /\b(?:shuffle|underdeck|topdeck|deck|pile|return|exchange)\b/i,
};
const BY_ACTION: Record<string, RegExp> = {
  DRAW,
  DRAW_MULTIPLE: DRAW,
  SHUFFLE_INTO_DECK: /\b(?:shuffle|return|exchange)\b/i,
  MOVE_TO_TOP_OF_DECK: /\b(?:topdeck|top|return)\b/i,
  MOVE_TO_BOTTOM_OF_DECK: /\b(?:underdeck|bottom|beneath)\b/i,
  RESCUE_LOST_SOUL: /\b(?:rescue|surrender|redeem)/i,
  SURRENDER_LOST_SOUL: /\b(?:rescue|surrender|redeem)/i,
  MEEK: /\bmeek/i,
  UNMEEK: /\bmeek/i,
};

/** Card kinds an ability names, and the card types they mean. */
const KINDS: [RegExp, RegExp][] = [
  [/\bevil characters?\b/i, /evil character/i],
  [/\bheroe?s?\b/i, /hero/i],
  [/(?<!evil )\bcharacters?\b|\b(?:humans?|kings?|priests?|prophets?|warriors?|giants?|demons?|animals?|magicians?|angels?)\b/i, /hero|evil character/i],
  [/\b(?:enhancements?|weapons?|covenants?|curses?)\b/i, /GE|EE|covenant|curse|enhancement/i],
  [/\b(?:artifacts?|idols?)\b/i, /artifact|covenant|curse/i],
  [/\bdominants?\b/i, /dominant/i],
  [/\bsouls?\b/i, /lost soul|^LS/i],
  [/\b(?:sites?|cit(?:y|ies))\b/i, /site|city/i],
  [/\bfortress(?:es)?\b/i, /fortress/i],
];

/** Does some sentence say `verb` of a card like one of these? A sentence that
 *  names no kind of card ("discard a card", "discard a giant") covers any. */
function says(ability: string, verb: RegExp, types: string[]): boolean {
  return ability.replace(/\b([ON])\.T\./g, '$1T').split(/[.;:]/).some((sentence) => {
    const at = sentence.search(verb);
    if (at < 0) return false;
    // What it is done to comes after the verb: "if used by a Hero, discard …".
    const object = sentence.slice(at);
    const kinds = KINDS.filter(([word]) => word.test(object));
    if (kinds.length === 0 || /\bcards?\b/i.test(object)) return true;
    return types.some((type) => !type || kinds.some(([, is]) => is.test(type)));
  });
}

export function couldHaveCaused(card: OwnedCardRow, action: Logged, cards: readonly CardRow[]): boolean {
  if (!card.cardName) return true; // a Forge card this viewer may not read
  const text = card.specialAbility;
  const p = read(action.payload);
  // A right-click ability logs whose it was.
  if (p.sourceCardName) return p.sourceCardName === card.cardName;
  if (p.redirected === 'drew') return false; // a drawn Lost Soul stays in play

  const byOther = action.playerId !== card.ownerId && !OTHER_PLAYER.test(text);
  const verb = BY_ACTION[action.actionType];
  if (verb === DRAW) return DRAW.test(text) && !byOther;

  const types: string[] = (p.cards ?? [p]).map((moved: any) => {
    const name = moved.name ?? moved.cardName;
    return cards.find((c) => (p.cardInstanceId ? c.id.toString() === p.cardInstanceId : c.cardName === name))?.cardType ?? '';
  });
  if (verb) return says(text, verb, types);

  const to: string | undefined = action.actionType === 'ENTER_BATTLE' ? 'battle' : p.to ?? p.toZone;
  if (!to) return true;
  if (TO_ZONE[to]) return says(text, TO_ZONE[to], types);

  if (p.from === to || p.cards?.some((c: any) => c.from === to)) return !byOther && says(text, TAKE, types);

  // Into battle, a Territory or a land.
  if (fromHand(p) || to === 'battle') {
    // Most of these are simply the next card someone played.
    if (byOther) return false;
    if (types.includes('Dominant') && !/\bdominant/i.test(text)) return false;
    return says(text, PLAY, types) || (types.some((cardType) => isCharacterCard({ cardType })) && BRING_CHARACTER.test(text));
  }
  return says(text, PLAY, types) || BRING_CHARACTER.test(text) || says(text, MOVE_IN_PLAY, types);
}

const fromHand = (p: Record<string, any>) => p.from === 'hand' || !!p.cards?.some((c: any) => c.from === 'hand');

/** Of `actions`, the ones only this card could have caused among the cards
 *  played this phase. Draws are left to drawCauses, which also counts them;
 *  a card played from hand may just have been played. */
export function onlyThisCard(
  card: OwnedCardRow, actions: readonly Logged[], log: readonly Logged[], cards: readonly OwnedCardRow[], battleOpen: boolean,
): Set<string> {
  const phase = currentPhase(log, battleOpen);
  return new Set(actions.filter((action) => {
    const p = read(action.payload);
    if (BY_ACTION[action.actionType] === DRAW || (fromHand(p) && isPlayed('hand', p.to ?? p.toZone))) return false;
    if (!couldHaveCaused(card, action, cards)) return false;
    const played = phase.filter((a) => a.id < action.id).flatMap((a) => {
      const q = read(a.payload);
      if (a.actionType === 'MOVE_CARDS_BATCH' && isPlayed('', q.toZone)) return (q.cards ?? []).map((c: any) => cards.find((r) => r.cardName === c.name));
      if (a.actionType === 'ENTER_BATTLE' || (a.actionType === 'MOVE_CARD' && isPlayed(q.from, q.to))) return [cards.find((r) => r.id.toString() === q.cardInstanceId)];
      return [];
    });
    return !played.some((other) => other && other.id !== card.id && other.notes !== 'Negated' && couldHaveCaused(other, action, cards));
  }).map((a) => a.id.toString()));
}
