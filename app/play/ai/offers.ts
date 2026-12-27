/**
 * When to stop and ask the person about Dominants.
 *
 * The rules offer a Dominant after every single action. Asking each time would
 * bury the game in "No Dominant now", so most offers are passed for them and
 * kept open instead (`held`): the Dominant can be played from hand for as long
 * as nothing else has happened. They are asked outright only when a battle
 * would move on without them, and then only for a Dominant whose timing
 * matters. That is any but Son of God, and never with auto-pass on. A stop the
 * person set always pauses the computer, whatever they hold.
 */

import type { Player } from '@/lib/battleRules/engine';
import { playGame, type GameState } from '@/lib/battleRules/game';

export interface Table {
  state: GameState;
  /** The latest Dominant offer passed for the person. Playing the Dominant goes from here. */
  held?: GameState;
  /** Never stop to ask about Dominants. */
  autoPass?: boolean;
  /** Stops set on the computer's turn, as on the online table: each works once. */
  stops?: string[];
  /** The stop where the computer waits for the person now. */
  stopped?: string;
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

const GATES = ['upkeep', 'preparation', 'battle', 'discard', 'end'];
/** Where each stage is on the turn's line of gates: gate i lies between i and i + 1. */
const AT = { draw: 0, preparation: 2, attack: 3, battle: 3, discard: 4, over: 5 };

/** The first stop set for the other player's turn that lies between these two moments. */
function stopBetween(from: GameState, to: GameState, me: Player, stops: string[]): string | undefined {
  const theirs = from.active !== me;
  if (to.game.stage === 'over' || (!theirs && to.active === me)) return undefined;
  const start = theirs ? AT[from.game.stage] : 0;
  const end = theirs && to.game.turn !== from.game.turn ? 5 : AT[to.game.stage];
  return GATES.slice(start, end).find((g) => stops.includes(g));
}

const without = (stops: string[] | undefined, gate: string) => stops?.filter((g) => g !== gate);

/** The table after `state` came about, with the offers that need no question passed. */
export function settle(state: GameState, me: Player, { autoPass, stops, held }: Omit<Table, 'state'> = {}): Table {
  while (state.decision?.kind === 'dominant' && state.decision.player === me) {
    if (state.game.stage === 'battle' && !autoPass && timed(state) && !choosesNext(state, me)) return { state, autoPass, stops };
    const next = decline(state);
    const gate = stopBetween(state, next, me, stops ?? []);
    if (gate) return { state, autoPass, stops: without(stops, gate), stopped: gate };
    held = state;
    state = next;
  }
  return { state, held, autoPass, stops };
}

/** Make a move in `table.state`. An offer is still open only while the AI has just declined its own. */
export function advanceTable(table: Table, index: number, me: Player): Table {
  const { decision } = table.state;
  const next = playGame(table.state, index);
  const gate = stopBetween(table.state, next, me, table.stops ?? []);
  const stops = gate ? without(table.stops, gate) : table.stops;
  // The computer has not moved yet: it thinks again once the person lets it go on.
  if (gate && decision!.player !== me) return { ...table, stops, stopped: gate };
  const declined = decision!.kind === 'dominant' && decision!.player !== me && index === decision!.options.length - 1;
  const after = settle(next, me, { autoPass: table.autoPass, stops, held: declined ? table.held : undefined });
  // The person's own move led past the stop, so it comes just after it.
  return gate && after.state.decision && after.state.decision.player !== me ? { ...after, stopped: gate } : after;
}
