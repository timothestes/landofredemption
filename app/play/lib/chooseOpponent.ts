import { matchesDeckCard, type CardAbility } from '@/lib/cards/cardAbilities';
import type { TableCard } from './tableCard';

export type ChooseOpponent = Extract<CardAbility, { type: 'choose_opponent' }>;

/** Which side the chosen character fights on. An ability that says so can be used only from the other one. */
export function chosenSide(ability: ChooseOpponent, source: TableCard, attackerOwnerId: string): 'block' | 'attack' | null {
  const side = source.ownerId === attackerOwnerId ? 'block' : 'attack';
  return ability.to === 'oppose' || ability.to === side ? side : null;
}

/**
 * The characters that `source` may choose: owned by the opponent, in any
 * Territory (REG, Choose Opponent), so one of theirs that `source`'s player has
 * taken counts, and one that they have taken does not. Only Evil Characters
 * block and only Heroes attack. Protection and "if alone" are for the players.
 */
export function opponentsToChoose(ability: ChooseOpponent, source: TableCard, side: 'block' | 'attack', cards: readonly TableCard[]): TableCard[] {
  const type = side === 'block' ? 'Evil Character' : 'Hero';
  return cards.filter((c) => c.zone === 'territory' && !c.faceDown
    && (c.ownerId !== source.ownerId) !== !!c.borrowed
    && matchesDeckCard(c, ability.match.map((m) => ({ ...m, types: [type] }))));
}
