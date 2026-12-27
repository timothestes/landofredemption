/**
 * When to stop and ask the person about Dominants.
 *
 * The rules offer a Dominant after every single action. Asking each time would
 * bury the game in "No Dominant now", so most offers are passed for them and
 * kept open instead (`held`): the Dominant can be played from hand for as long
 * as nothing else has happened. They are asked outright only when a battle
 * would move on without them, and then only for a Dominant whose timing
 * matters. That is any but Son of God, and never with auto-pass on.
 */

import type { Player } from '@/lib/battleRules/engine';
import { playGame, type GameState } from '@/lib/battleRules/game';

export interface Table {
  state: GameState;
  /** The latest Dominant offer passed for the person. Playing the Dominant goes from here. */
  held?: GameState;
  /** Never stop to ask about Dominants. */
  autoPass?: boolean;
}

/** "No Dominant now" is always the last option. */
const decline = (s: GameState) => playGame(s, s.decision!.options.length - 1);

/** Would `me` choose next if nobody played a Dominant? */
function choosesNext(s: GameState, me: Player): boolean {
  while (s.decision?.kind === 'dominant') s = decline(s);
  return s.decision?.player === me;
}

/** Whether any Dominant on offer is one whose moment matters. */
const timed = (s: GameState) =>
  s.decision!.options.some((o) => o.cards.length > 0 && s.cards[o.cards[0]].name !== 'Son of God');

/** The table after `state` came about, with the offers that need no question passed. */
export function settle(state: GameState, me: Player, { autoPass, held }: Omit<Table, 'state'> = {}): Table {
  while (state.decision?.kind === 'dominant' && state.decision.player === me) {
    if (state.game.stage === 'battle' && !autoPass && timed(state) && !choosesNext(state, me)) return { state, autoPass };
    held = state;
    state = decline(state);
  }
  return { state, held, autoPass };
}

/** Make a move in `table.state`. An offer is still open only while the AI has just declined its own. */
export function advanceTable(table: Table, index: number, me: Player): Table {
  const { decision } = table.state;
  const declined = decision!.kind === 'dominant' && decision!.player !== me && index === decision!.options.length - 1;
  return settle(playGame(table.state, index), me, { autoPass: table.autoPass, held: declined ? table.held : undefined });
}
