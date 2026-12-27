/**
 * When to stop and ask the person about Dominants.
 *
 * The rules offer a Dominant after every single action. Asking each time would
 * bury the game in "No Dominant now", so:
 *  - if the person is about to choose something else anyway, the offer is folded
 *    into that choice (`held`), and their Dominants stay playable from hand;
 *  - on the AI's turn outside battle, it is passed for them;
 *  - only when a battle would move on without them are they asked outright.
 */

import type { Player } from '@/lib/battleRules/engine';
import { playGame, type GameState } from '@/lib/battleRules/game';

export interface Table {
  state: GameState;
  /** The Dominant offer folded into the choice in `state`. Playing a Dominant goes from here. */
  held?: GameState;
}

/** "No Dominant now" is always the last option. */
const decline = (s: GameState) => playGame(s, s.decision!.options.length - 1);

/** Would `me` choose next if nobody played a Dominant? */
function choosesNext(s: GameState, me: Player): boolean {
  while (s.decision?.kind === 'dominant') s = decline(s);
  return s.decision?.player === me;
}

/** The table after `state` came about, with the offers that need no question answered. */
export function settle(state: GameState, me: Player, held?: GameState): Table {
  while (state.decision?.kind === 'dominant' && state.decision.player === me) {
    const mine = choosesNext(state, me);
    if (!mine && state.game.stage === 'battle') return { state };
    held = mine ? state : undefined;
    state = decline(state);
  }
  return { state, held };
}

/** Make a move in `table.state`. An offer is still open only while the AI has just declined its own. */
export function advanceTable(table: Table, index: number, me: Player): Table {
  const { decision } = table.state;
  const declined = decision!.kind === 'dominant' && decision!.player !== me && index === decision!.options.length - 1;
  return settle(playGame(table.state, index), me, declined ? table.held : undefined);
}
