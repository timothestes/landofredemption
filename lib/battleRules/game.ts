/**
 * A whole game between the K and L starter decks, on top of the battle rules.
 *
 * Driven the same way as a battle: `state.decision` lists every legal move and
 * `playGame(state, i)` makes one. Written from the REG (v11.1) and the rules
 * lead's answers in `discord_ruling_messages`:
 *  - Each player draws 8 and replaces Lost Souls. The first player does not draw
 *    on turn 1; every other turn starts with 3 cards.
 *  - No card leaves a Reserve in the first round (each player's first turn).
 *  - Before or after the battle a player may put down characters, Fortresses,
 *    face-down Artifacts and weapons, and one territory class Enhancement a turn.
 *    An Artifact may be activated before the battle only, once a turn.
 *  - After anything the active player does, that player and then the opponent may
 *    play a Dominant.
 *  - A negate reaches only what happened in the same phase.
 *  - The fifth Lost Soul wins on the spot.
 *
 * Left out because it never helps a player with these decks: turning an
 * Artifact off without activating another, and playing a Dominant before the
 * turn's draw.
 */

import { abilityOf } from './abilities';
import { STARTER_CARDS, STARTER_RESERVES } from './cards';
import {
  addCard, advance, ask, attackMoves, battleStep, defOf, drawCards, handOf, inPlay, isCharacter,
  kindOf, move, moveCard, nextRandom, offerDominant, other, play, playInPlace, playOnce, push, say, sharesBrigade, shuffle,
  type BattleState, type Driver, type GameInfo, type GameStep, type Move, type Player, type Task,
} from './engine';

export type GameState = BattleState & { game: GameInfo };

export const SOULS_TO_WIN = 5;
const MAX_HAND = 8;

export interface GameSetup {
  /** The deck in each seat. */
  decks?: ['K' | 'L', 'K' | 'L'];
  /** Who takes the first turn. Left out, it is random. */
  first?: Player;
  /** Both players roll a d20, and the higher roll chooses who takes the first turn. */
  roll?: boolean;
  seed?: number;
  /** Turns, counting both players', before the game goes to whoever has rescued more. */
  turnLimit?: number;
}

export function createGame({ decks = ['K', 'L'], first, roll, seed = 1, turnLimit = 60 }: GameSetup = {}): GameState {
  const names: [string, string] = decks[0] === decks[1]
    ? ['The first player', 'The second player']
    : [`The ${decks[0]} player`, `The ${decks[1]} player`];
  const s: GameState = {
    active: 0, names, cards: [], decks: [[], []], phase: 'done', dominantOffers: [], lastPlay: 0, passes: 0,
    tasks: [], clock: 0, random: seed, log: [],
    game: { turn: 1, stage: 'draw', playedTerritoryClass: false, activatedArtifact: false, turnLimit, moves: [] },
  };
  for (const p of [0, 1] as const) {
    const reserve = STARTER_RESERVES[decks[p]];
    for (const c of STARTER_CARDS.filter((x) => x.deck === decks[p])) {
      addCard(s, p, `${c.name}|${c.deck}`, reserve.includes(c.name) ? 'reserve' : 'deck');
    }
    shuffle(s, p);
  }
  if (roll) return rollForFirst(s);
  s.active = first ?? (nextRandom(s) < 0.5 ? 0 : 1);
  say(s, `${names[s.active]} goes first.`);
  // Both players have drawn before any Lost Soul's ability happens.
  const souls = [s.active, other(s.active)].flatMap((p) => drawCards(s, p, MAX_HAND).souls);
  push(s, ...souls);
  advance(s, GAME);
  return s;
}

/** The pre-game phase (REG 11.1): opening hands, then a random winner chooses who takes the first turn, then Lost Souls activate. */
function rollForFirst(s: GameState): GameState {
  const souls: [Task[], Task[]] = [drawCards(s, 0, MAX_HAND).souls, drawCards(s, 1, MAX_HAND).souls];
  const d20 = () => 1 + Math.floor(nextRandom(s) * 20);
  const rolled: [number, number] = [d20(), d20()];
  while (rolled[0] === rolled[1]) rolled[1] = d20();
  s.game.roll = rolled;
  for (const p of [0, 1] as const) say(s, `${s.names[p]} rolls ${rolled[p]}.`);
  const winner: Player = rolled[0] > rolled[1] ? 0 : 1;
  const start = (player: Player): Task[] => [{ t: 'game', step: { do: 'first', player, souls } }];
  ask(s, winner, 'first', 'Choose who goes first.', [move('Go first', [], ...start(winner)), move('Go second', [], ...start(other(winner)))]);
  return s;
}

/** Make the legal move at `index` in `state.decision.options`. The state passed in is not changed. */
export function playGame(state: GameState, index: number): GameState {
  const next = play(state, index, GAME) as GameState;
  next.game.moves?.push(index);
  return next;
}

/** How the table looked on the way to where a move led. */
export interface Step {
  state: GameState;
  /** It is about to be decided who wins the battle. */
  ending: boolean;
}

/**
 * The same, with the moments in between that have to be seen to follow it: a
 * card that came into battle and is about to leave it again, one that is about
 * to start again because what negated it is gone, and a battle just before it
 * is decided.
 */
export function playInSteps(state: GameState, index: number): { state: GameState; steps: Step[] } {
  const steps: Step[] = [];
  const next = structuredClone(state);
  const inBattle = (s: GameState) => new Set(s.cards.filter((c) => c.zone === 'battle').map((c) => c.id));
  let seen = inBattle(state);
  /** The latest moment with cards in battle that have not been seen there. */
  let latest: { state: GameState; unseen: number[] } | undefined;
  const keep = (step: Step) => {
    steps.push(step);
    seen = inBattle(step.state);
    latest = undefined;
  };
  next.onStep = (what) => {
    if (latest?.unseen.some((id) => next.cards[id].zone !== 'battle')) keep({ state: latest.state, ending: false });
    const unseen = [...inBattle(next)].filter((id) => !seen.has(id));
    if (!what && unseen.length === 0) return;
    const now = structuredClone({ ...next, onStep: undefined });
    if (what) keep({ state: now, ending: what === 'ending' });
    else latest = { state: now, unseen };
  };
  playGameInPlace(next, index);
  next.onStep();
  next.onStep = undefined;
  next.game.moves?.push(index);
  return { state: next, steps };
}

/** The same on the state itself, for the AI's own copies. It does not note the move. */
export const playGameInPlace = (s: GameState, index: number) => playInPlace(s, index, GAME);

export function soulsRescuedBy(s: BattleState, player: Player): number {
  let count = 0;
  for (const c of s.cards) if (c.zone === 'redeemed' && c.side === player) count++;
  return count;
}

const GAME: Driver = {
  next: (s) => nextTurnStep(s as GameState),
  run: (s, step) => runStep(s as GameState, step),
  over(state) {
    const s = state as GameState;
    if (s.game.stage === 'over') return true;
    const rescued = [0, 0];
    for (const c of s.cards) if (c.zone === 'redeemed') rescued[c.side]++;
    if (rescued[0] < SOULS_TO_WIN && rescued[1] < SOULS_TO_WIN) return false;
    const winner: Player = rescued[0] >= SOULS_TO_WIN ? 0 : 1;
    say(s, `${s.names[winner]} wins with ${SOULS_TO_WIN} Lost Souls.`);
    finish(s, winner);
    return true;
  },
};

function finish(s: GameState, winner: Player | 'tie') {
  s.game.winner = winner;
  s.game.stage = 'over';
  s.tasks = [];
}

// ─── The turn ───────────────────────────────────────────────────────

function nextTurnStep(s: GameState): boolean {
  if (battleStep(s)) return true;
  const me = s.active;
  const { game } = s;
  if (game.stage === 'battle') {
    // The battle has just ended.
    enterPhase(s, 'discard');
    return true;
  }
  const offered = s.dominantOffers.shift();
  if (offered !== undefined) {
    offerDominant(s, offered);
    return true;
  }
  switch (game.stage) {
    case 'draw': {
      say(s, `Turn ${game.turn}: ${s.names[me]}.`);
      enterPhase(s, 'preparation');
      if (game.turn === 1) return true;
      const { drawn, souls } = drawCards(s, me, 3);
      say(s, `${s.names[me]} draws ${drawn.length} for the turn.`);
      push(s, ...souls);
      return true;
    }
    case 'preparation':
      ask(s, me, 'turn', 'Before the battle.', [
        ...putDownMoves(s), ...activateMoves(s),
        move('Go to battle', [], { t: 'game', step: { do: 'next', stage: 'attack' } }),
      ]);
      return true;
    case 'attack': {
      const attacks = attackMoves(s);
      const skip: GameStep = { do: 'next', stage: 'discard' };
      if (attacks.length === 0) push(s, { t: 'game', step: skip });
      else {
        ask(s, me, 'attack', 'Attack with a Hero, or not at all.', [
          ...attacks.map((a): Move => ({ ...a, then: [{ t: 'game', step: { do: 'beginBattle' } }, ...a.then] })),
          move('Do not attack', [], { t: 'game', step: skip }),
        ]);
      }
      return true;
    }
    case 'discard': {
      const hand = handOf(s, me);
      ask(s, me, 'turn', 'After the battle.', [
        ...putDownMoves(s),
        ...hand.map((c) => move(`Discard ${c.name}`, [c.id], { t: 'game', step: { do: 'discard', id: c.id } })),
        ...(hand.length > MAX_HAND ? [] : [move('End the turn', [], { t: 'game', step: { do: 'next', stage: 'draw' } })]),
      ]);
      return true;
    }
    default:
      return false;
  }
}

/** Nothing from an earlier phase can be negated, and a negate lasts only until its phase ends. */
function enterPhase(s: GameState, stage: GameInfo['stage']) {
  s.game.stage = stage;
  s.dominantOffers = stage === 'attack' ? [] : [s.active, other(s.active)];
  s.cards = s.cards.filter((c) => c.zone !== 'past');
  for (const c of s.cards) {
    c.negated = false;
    if (c.negatedBy.length) c.negatedBy = [];
    if (c.changes.length) c.changes = [];
    if (c.undone.length) c.undone = [];
    if (c.stopped.length) c.stopped = [];
    if (!inPlay(c)) c.equippedTo = undefined;
  }
}

function endTurn(s: GameState) {
  const { game } = s;
  enterPhase(s, 'draw');
  // Both players had the chance after the last thing the active player did.
  s.dominantOffers = [];
  if (game.turn >= game.turnLimit) {
    const [a, b] = [soulsRescuedBy(s, 0), soulsRescuedBy(s, 1)];
    say(s, `The game stops after ${game.turn} turns, ${a} Lost Souls to ${b}.`);
    game.timeout = true;
    return finish(s, a === b ? 'tie' : a > b ? 0 : 1);
  }
  game.turn++;
  game.playedTerritoryClass = false;
  game.activatedArtifact = false;
  s.active = other(s.active);
  for (const c of s.cards) {
    c.entered = false;
    c.used = false;
  }
}

// ─── What a player can do outside battle ────────────────────────────

function putDownMoves(s: GameState): Move[] {
  const me = s.active;
  const mine = s.cards.filter((c) => c.owner === me && c.zone === 'territory');
  const characters = mine.filter(isCharacter);
  const step = (label: string, id: number, what: GameStep) => move(label, [id], { t: 'game', step: what });
  return handOf(s, me).flatMap((c): Move[] => {
    const def = defOf(c);
    const moves: Move[] = [];
    if (isCharacter(c)) moves.push(step(`Put ${c.name} in territory`, c.id, { do: 'put', id: c.id, to: 'territory' }));
    if (def.kind === 'fortress') moves.push(step(`Play ${c.name}`, c.id, { do: 'put', id: c.id, to: 'territory' }));
    if (def.artifactUse) moves.push(step(`Put ${c.name} face down in the Artifact pile`, c.id, { do: 'put', id: c.id, to: 'pile' }));
    if (def.weapon) {
      const free = characters.filter((h) => defOf(h).warrior && sharesBrigade(h, c) && !mine.some((w) => w.equippedTo === h.id));
      moves.push(...free.map((h) => move(`Equip ${c.name} to ${h.name}`, [c.id, h.id], { t: 'game', step: { do: 'equip', id: c.id, holder: h.id } })));
    }
    if (def.territoryClass && !s.game.playedTerritoryClass && characters.some((h) => sharesBrigade(h, c))) {
      moves.push(step(`Play ${c.name} in territory`, c.id, { do: 'territoryClass', id: c.id }));
    }
    return moves;
  });
}

/** One activation a turn. Keeping an active Covenant or Curse going counts, and uses its ability again. */
function activateMoves(s: GameState): Move[] {
  if (s.game.activatedArtifact) return [];
  return s.cards
    .filter((c) => c.owner === s.active && defOf(c).artifactUse &&
      (c.zone === 'hand' || c.zone === 'pile' || (c.zone === 'territory' && abilityOf(defOf(c).text)?.asArtifact)))
    .map((c) => move(`${c.zone === 'territory' ? 'Reactivate' : 'Activate'} ${c.name}`, [c.id], { t: 'game', step: { do: 'artifact', id: c.id } }));
}

function runStep(s: GameState, step: GameStep) {
  const me = s.active;
  const name = s.names[me];
  const respond = () => { s.dominantOffers = [me, other(me)]; };
  switch (step.do) {
    case 'next':
      if (step.stage === 'draw') return endTurn(s);
      if (s.game.stage === 'attack') say(s, `${name} does not attack.`);
      return enterPhase(s, step.stage);
    case 'first': {
      const { player, souls } = step;
      const winner: Player = s.game.roll![0] > s.game.roll![1] ? 0 : 1;
      s.active = player;
      say(s, `${s.names[winner]} chooses ${player === winner ? '' : `${s.names[player].replace(/^The/, 'the')} `}to go first.`);
      return push(s, ...souls[player], ...souls[other(player)]);
    }
    case 'beginBattle':
      s.game.stage = 'battle';
      s.phase = 'block';
      s.outcome = undefined;
      return;
    case 'put': {
      const c = s.cards[step.id];
      say(s, step.to === 'pile' ? `${name} puts a card face down in the Artifact pile.` : `${name} ${defOf(c).kind === 'fortress' ? 'plays' : 'puts'} ${c.name}${defOf(c).kind === 'fortress' ? '' : ' in territory'}.`);
      moveCard(s, c.id, { zone: step.to, side: me });
      if (defOf(c).kind === 'fortress') push(s, { t: 'activate', card: c.id });
      return respond();
    }
    case 'equip': {
      const c = s.cards[step.id];
      say(s, `${name} equips ${c.name} to ${s.cards[step.holder].name}.`);
      moveCard(s, c.id, { zone: 'territory', side: me });
      c.equippedTo = step.holder;
      return respond();
    }
    case 'territoryClass': {
      const c = s.cards[step.id];
      say(s, `${name} plays ${c.name} in territory.`);
      s.game.playedTerritoryClass = true;
      playOnce(s, c);
      return respond();
    }
    case 'artifact': {
      const c = s.cards[step.id];
      s.game.activatedArtifact = true;
      const active = s.cards.find((x) => x.owner === me && x.zone === 'territory' && kindOf(x) === 'artifact');
      if (active && active !== c) {
        moveCard(s, active.id, { zone: 'pile', side: me });
        say(s, `${name} turns ${active.name} face down.`);
      }
      if (active !== c) moveCard(s, c.id, { zone: 'territory', side: me });
      say(s, `${name} ${active === c ? 'reactivates' : 'activates'} ${c.name}.`);
      const effects = abilityOf(defOf(c).text)?.asArtifact;
      if (effects) push(s, { t: 'effects', card: c.id, effects });
      return respond();
    }
    case 'discard':
      say(s, `${name} discards ${s.cards[step.id].name} from hand${handOf(s, me).length > MAX_HAND ? ` to get down to ${MAX_HAND} cards` : ''}.`);
      moveCard(s, step.id, { zone: 'discard', side: me });
      return respond();
  }
}
