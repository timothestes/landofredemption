/**
 * When to stop and ask the person about Dominants.
 *
 * The rules offer a Dominant after every single action. Asking each time would
 * bury the game in "No Dominant now", so most offers are passed for them and
 * kept open instead (`held`): the Dominant can be played from hand for as long
 * as nothing else has happened. They are asked outright only when a battle
 * would move on without them, they are not winning it, and they hold a Dominant
 * whose timing matters. That is any but Son of God, and never with auto-pass on. A stop the
 * person set always pauses the computer, whatever they hold.
 */

import { charactersOf, defOf, standing, type Player } from '@/lib/battleRules/engine';
import { playInSteps, type GameState, type Step } from '@/lib/battleRules/game';

export interface Table {
  state: GameState;
  /** What the last move did on the way here, to be shown first. */
  steps?: Step[];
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
const decline = (s: GameState) => playInSteps(s, s.decision!.options.length - 1);

/**
 * Would `me` choose next if nobody played a Dominant? Giving up a Lost Soul comes too late to count, unless they
 * still have a character in battle: then they just let the battle end themselves, with the Dominant on offer.
 */
function choosesNext(s: GameState, me: Player): boolean {
  const emptied = charactersOf(s, me).length === 0;
  while (s.decision?.kind === 'dominant') s = decline(s).state;
  return s.decision?.player === me && !(emptied && s.decision.kind === 'surrender');
}

/** Whether any Dominant on offer is one whose moment matters. */
const timed = (s: GameState) =>
  s.decision!.options.some((o) => o.cards.length > 0 && s.cards[o.cards[0]].name !== 'Son of God');

/** Nothing for a Dominant to save: `me` is ahead, or is attacking and nobody blocks. */
function goingWell(s: GameState, me: Player): boolean {
  if (charactersOf(s, me).length === 0) return false;
  if (charactersOf(s, me === 0 ? 1 : 0).length === 0) return true;
  const { attackerBeaten, defenderBeaten } = standing(s);
  return attackerBeaten !== defenderBeaten && (s.active === me ? defenderBeaten : attackerBeaten);
}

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

/** A battle that has been seen to end is not taken back for a Dominant. */
const battleOver = (from: GameState, to: GameState) => from.game.stage === 'battle' && (to.game.stage !== 'battle' || to.decision?.kind === 'surrender');

const without = (stops: string[] | undefined, gate: string) => stops?.filter((g) => g !== gate);

/**
 * The computer has just passed, and there is nothing `me` could play: asked to
 * pass as well, a person would think their last click had failed.
 */
const onlyPass = (s: GameState, me: Player) =>
  s.decision?.kind === 'initiative' && s.decision.player === me && s.decision.options.length === 1 && s.passes > 0
  && !s.cards.some((c) => c.owner === me && c.zone === 'hand' && defOf(c).kind === 'dominant');

/** The table after `state` came about, with the offers that need no question passed. */
export function settle(state: GameState, me: Player, { autoPass, stops, held, steps = [] }: Omit<Table, 'state'> = {}): Table {
  while ((state.decision?.kind === 'dominant' && state.decision.player === me) || onlyPass(state, me)) {
    const offer = state.decision!.kind === 'dominant';
    if (offer && state.game.stage === 'battle' && !autoPass && timed(state) && !goingWell(state, me) && !choosesNext(state, me)) return { state, autoPass, stops, steps };
    const { state: next, steps: more } = decline(state);
    const gate = stopBetween(state, next, me, stops ?? []);
    if (gate) return { state, autoPass, stops: without(stops, gate), stopped: gate, steps };
    held = offer && !battleOver(state, next) ? state : undefined;
    steps = [...steps, ...more];
    state = next;
  }
  return { state, held, autoPass, stops, steps };
}

/** Make a move in `table.state`. An offer is still open only while the AI has just declined its own. */
export function advanceTable(table: Table, index: number, me: Player): Table {
  const { decision } = table.state;
  const { state: next, steps } = playInSteps(table.state, index);
  const gate = stopBetween(table.state, next, me, table.stops ?? []);
  const stops = gate ? without(table.stops, gate) : table.stops;
  // The computer has not moved yet: it thinks again once the person lets it go on.
  if (gate && decision!.player !== me) return { ...table, stops, stopped: gate };
  const declined = decision!.kind === 'dominant' && decision!.player !== me && index === decision!.options.length - 1;
  const after = settle(next, me, { autoPass: table.autoPass, stops, held: declined ? table.held : undefined, steps });
  // The person's own move led past the stop, so it comes just after it.
  return gate && after.state.decision && after.state.decision.player !== me ? { ...after, stopped: gate } : after;
}
