/**
 * Which cards changed places in a move, for CardFlights to carry them across the
 * table. The table itself deals cards from a deck to a hand, a discard pile, a
 * Reserve and the Land of Bondage, so those are left to it.
 */

import type { Player } from '@/lib/battleRules/engine';
import type { GameState } from '@/lib/battleRules/game';

export interface CardMove {
  card: number;
  from: string;
  to: string;
  /** Played and already spent: it is held up over the table on its way to the discard pile. */
  shown: boolean;
}

const DEALT_BY_TABLE = ['hand', 'discard', 'reserve', 'bondage'];

/** In the order they happened. `used` are the cards the move was made with. */
export function cardMoves(was: GameState, now: GameState, used: readonly number[]): CardMove[] {
  return now.cards
    .filter((c) => {
      const from = was.cards[c.id]?.zone;
      return from && c.zone !== 'past' && from !== c.zone && !(from === 'deck' && DEALT_BY_TABLE.includes(c.zone));
    })
    .sort((a, b) => Number(used.includes(b.id)) - Number(used.includes(a.id)) || a.movedAt - b.movedAt || a.id - b.id)
    .map((c) => {
      const from = was.cards[c.id].zone;
      return { card: c.id, from, to: c.zone, shown: used.includes(c.id) && from === 'hand' && c.zone === 'discard' };
    });
}

/** Whether `me` sees the face of a card lying there. */
export const faceSeen = (s: GameState, me: Player, card: number, zone: string, revealed: boolean) =>
  zone === 'hand' || zone === 'reserve' ? s.cards[card].owner === me || revealed
    : zone !== 'deck' && !(zone === 'pile' && s.cards[card].owner !== me);

export const FLIGHT_MS = 650;
/** From where the person let go of a card to its place there: how long it takes, and how fast it closes in. */
export const SETTLE_MS = 300;
export const SETTLE_PACE_MS = 50;
/** Time over the middle of the table for a card that is played and spent at once. */
export const SHOWN_MS = 900;
const STAGGER_MS = 130;
const MOST_SPREAD_MS = 780;

/** When each of `count` cards sets off, in ms from now. */
export const departures = (count: number) => {
  const gap = count > 1 ? Math.min(STAGGER_MS, MOST_SPREAD_MS / (count - 1)) : 0;
  return Array.from({ length: count }, (_, i) => i * gap);
};
