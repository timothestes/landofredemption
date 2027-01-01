import type { GameCard, ZoneId } from '@/app/shared/types/gameCard';
import type { TargetingRequest } from '@/app/shared/types/gameActions';
import { matchesDeckCard, sharesWith, type CardAbility } from '@/lib/cards/cardAbilities';

export type PileExchange = Extract<CardAbility, { type: 'exchange_with_deck' | 'exchange_with_reserve' | 'exchange_with_discard' }>;
export type ExchangeAbility = PileExchange | Extract<CardAbility, { type: 'exchange_in_play' }>;

const PILES = { exchange_with_deck: 'deck', exchange_with_reserve: 'reserve', exchange_with_discard: 'discard' } as const;
export const exchangePile = (a: PileExchange) => PILES[a.type];

export const isExchange = (a: CardAbility | undefined): a is ExchangeAbility =>
  a?.type === 'exchange_in_play' || (!!a && a.type in PILES);

/** The cards on the table, or in the player's own hand, that fit one side of an exchange. */
function choices(cards: readonly GameCard[], side: { match: PileExchange['match']; zones: readonly ZoneId[]; whose?: string }) {
  return cards.filter((c) => side.zones.includes(c.zone)
    && c.ownerId !== 'shared'
    && (c.zone === 'hand' ? c.ownerId === 'player1' : !c.isFlipped)
    && (side.whose === 'own' ? c.ownerId === 'player1' : side.whose === 'opponent' ? c.ownerId === 'player2' : true)
    && matchesDeckCard(c, side.match));
}

/** The cards a pile's window offers for the card that goes there. */
export function exchangeFilter(ability: PileExchange, given: GameCard | undefined) {
  return {
    label: ability.target,
    matches: (c: GameCard) => matchesDeckCard(c, ability.match)
      && (!ability.same || !given || sharesWith(c, given, ability.same)),
  };
}

interface ExchangeTable {
  /** Both players' cards. */
  cards: readonly GameCard[];
  beginTargeting: (req: TargetingRequest) => void;
  openPile: (ability: PileExchange, given: GameCard) => void;
  swap: (given: GameCard, taken: GameCard) => void;
  say: (text: string) => void;
}

/**
 * Runs an exchange from a card's menu. A card that is in hand or in play is
 * clicked on the table: first the one given up, unless it is this card, then the
 * one it is exchanged with. One in a pile is picked in that pile's window.
 * A card in play with only one to choose is taken without asking.
 */
export function startExchange(ability: ExchangeAbility, sourceId: string, { cards, beginTargeting, openPile, swap, say }: ExchangeTable) {
  const pick = (from: GameCard[], prompt: string, then: (card: GameCard) => void) => {
    if (from.length === 1 && from[0].zone !== 'hand') return then(from[0]);
    beginTargeting({
      prompt,
      isEligible: (c) => from.some((f) => f.instanceId === c.instanceId),
      onSelect: (id) => then(from.find((f) => f.instanceId === id)!),
      onCancel: () => {},
    });
  };
  const take = (given: GameCard) => {
    if (ability.type !== 'exchange_in_play') return openPile(ability, given);
    const from = choices(cards, ability)
      .filter((c) => c.instanceId !== given.instanceId && c.instanceId !== sourceId && (!ability.same || sharesWith(c, given, ability.same)));
    if (!from.length) return say(`Nothing to exchange: no ${withoutArticle(ability.target)}`);
    pick(from, `Choose ${ability.target} to exchange it with`, (taken) => swap(given, taken));
  };
  if (!ability.give) {
    const source = cards.find((c) => c.instanceId === sourceId);
    if (source?.ownerId === 'player1') take(source);
    return;
  }
  const { give } = ability;
  const from = choices(cards, give).filter((c) => c.instanceId !== sourceId);
  if (!from.length) return say(`Nothing to exchange: no ${withoutArticle(give.target)}`);
  pick(from, `Choose ${give.target} to exchange`, take);
}

const withoutArticle = (target: string) => target.replace(/^(?:an?|your) /, '');
