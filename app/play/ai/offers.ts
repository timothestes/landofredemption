/**
 * When to stop and ask the person about Dominants.
 *
 * The rules offer a Dominant after every single action. Asking each time would
 * bury the game in "No Dominant now", so most offers are passed for them and
 * kept open instead (`held`): the Dominant can be played from hand for as long
 * as nothing else has happened. They are asked outright only when the computer's
 * attack would get through because they have no Evil Character left in battle,
 * and they hold a Dominant that adds one. Never with auto-pass on. A stop the
 * person set always pauses the computer, whatever they hold. While they have a
 * Dominant in hand to play from `held`, the computer gives them time to reach
 * for it (`needsTime`), and waits while it is picked up (`deciding` in AiTable).
 */

import { charactersOf, defOf, type Player } from '@/lib/battleRules/engine';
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
  /** They let this lost battle end: they are not asked about it again, whatever the computer still adds. */
  letGo?: boolean;
}

/** The person has the initiative because they are losing the battle. */
export const isLosing = (s: GameState) => s.decision?.kind === 'initiative' && s.decision.prompt.startsWith('You are losing');

/** "No Dominant now" is always the last option. */
const decline = (s: GameState) => playInSteps(s, s.decision!.options.length - 1);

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

/**
 * The Dominants that can still save a battle with nobody left to block: they add an Evil Character.
 * This list fits the K and L starter decks only. Go through it again when more cards or the full rules come in.
 */
export const SAVES_BATTLE = ['Murderous Command', 'Warrior Overtaken'];

/** The attack on `me` is about to get through with no Evil Character left in battle, and they hold a Dominant that adds one. */
function lastChance(s: GameState, me: Player): boolean {
  if (s.game.stage !== 'battle' || s.active === me || charactersOf(s, me).length > 0) return false;
  if (!s.decision!.options.some((o) => o.cards.length > 0 && SAVES_BATTLE.includes(s.cards[o.cards[0]].name))) return false;
  let after = s;
  while (after.decision?.kind === 'dominant') after = decline(after).state;
  return battleOver(s, after);
}

/**
 * The person could play a Dominant in this battle before the computer's next move: it must not come too soon.
 * Son of God alone is no reason to wait: it does the same at any other time.
 */
export const needsTime = ({ held, autoPass }: Table): boolean =>
  !autoPass && held?.game.stage === 'battle' && held.decision!.options.some((o) => o.cards.length > 0 && held.cards[o.cards[0]].name !== 'Son of God');

const without = (stops: string[] | undefined, gate: string) => stops?.filter((g) => g !== gate);

/**
 * The computer has just passed, and there is nothing `me` could play: asked to
 * pass as well, a person would think their last click had failed.
 */
const onlyPass = (s: GameState, me: Player) =>
  s.decision?.kind === 'initiative' && s.decision.player === me && s.decision.options.length === 1 && s.passes > 0
  && !s.cards.some((c) => c.owner === me && c.zone === 'hand' && defOf(c).kind === 'dominant');

/** The table after `state` came about, with the offers that need no question passed. */
export function settle(state: GameState, me: Player, { autoPass, stops, held, steps = [], letGo }: Omit<Table, 'state'> = {}): Table {
  const over = (s: GameState) => s.game.stage !== 'battle' || s.decision?.kind === 'surrender';
  letGo = (letGo && !over(state)) || undefined;
  while ((state.decision?.kind === 'dominant' && state.decision.player === me) || onlyPass(state, me) || (letGo && state.decision?.player === me && isLosing(state))) {
    const offer = state.decision!.kind === 'dominant';
    if (offer && !autoPass && lastChance(state, me)) return { state, autoPass, stops, steps, letGo };
    const { state: next, steps: more } = decline(state);
    const gate = stopBetween(state, next, me, stops ?? []);
    if (gate) return { state, autoPass, stops: without(stops, gate), stopped: gate, steps, letGo };
    held = offer && !battleOver(state, next) ? state : undefined;
    steps = [...steps, ...more];
    state = next;
    if (over(state)) letGo = undefined;
  }
  return { state, held, autoPass, stops, steps, letGo };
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
  const letGo = table.letGo || (decision!.player === me && isLosing(table.state) && decision!.options[index].cards.length === 0);
  const after = settle(next, me, { autoPass: table.autoPass, stops, held: declined ? table.held : undefined, steps, letGo });
  // The person's own move led past the stop, so it comes just after it.
  return gate && after.state.decision && after.state.decision.player !== me ? { ...after, stopped: gate } : after;
}
