/**
 * The AI opponent for the K and L starter decks.
 *
 * It never sees anything a person in its seat would not. Before thinking, it
 * reshuffles every card hidden from it (the other hand and deck, face-down
 * Artifacts, and the order of its own deck), so it plans against hands that
 * COULD be there. Cards in the other hand that it has been shown stay known. For each legal move it then plays the turn on many times,
 * and picks the move that turns out best. It remembers how those play-outs went,
 * so the next ones try the better replies more often, its own and the other
 * player's. Past what it has tried before, both play on quick instincts.
 *
 *  - `quickMove` is the instincts: one cheap look at the options, no planning.
 *  - `chooseMove` is the AI: it tests the options by playing on.
 *  - `follow` picks the next move in a play-out from what came of the ones before.
 */

import { abilityOf, type Effect } from './abilities';
import {
  charactersOf, defOf, handOf, isCharacter, isNegated, negateTargets, numbersOf, other, removeTargets, sharesBrigade, standing,
  type BattleState, type Card, type Move, type Player, type Task,
} from './engine';
import { playGameInPlace, soulsRescuedBy, SOULS_TO_WIN, type GameState } from './game';
import { chanceOf } from './judgment';

export type Random = () => number;

// ─── What a card is worth ───────────────────────────────────────────

const isSonOfGod = (c: Card) => c.name === 'Son of God';

/** Roughly how much a player would mind losing this card. */
function worth(c: Card): number {
  const def = defOf(c);
  if (isSonOfGod(c)) return 20;
  if (def.kind === 'dominant') return 9;
  if (isCharacter(c)) return 3 + (def.good[0] + def.good[1]) / 5;
  const first = abilityOf(def.text)?.effects?.[0]?.do;
  return first === 'negate' || first === 'remove' || first === 'removeAll' ? 6 : 4;
}

// ─── Instincts ──────────────────────────────────────────────────────

/** How good an option looks at a glance to the player who has to choose. */
export function glance(s: GameState, m: Move): number {
  const { player: me, kind } = s.decision!;
  const task = m.then.find((t) => t.t !== 'log');
  switch (kind) {
    case 'first': return 0;
    case 'turn': return glanceTurn(s, me, task);
    case 'attack': return task?.t === 'game' && task.step.do === 'next' ? 6 : glanceAttack(s, me, s.cards[m.cards[0]]);
    case 'block': return m.cards.length ? glanceBlock(s, me, s.cards[m.cards[0]]) : 0;
    case 'dominant': return task?.t === 'playDominant' ? glanceDominant(s, me, s.cards[task.card]) : 0;
    case 'initiative': return task?.t === 'playEnhancement' ? glanceEnhancement(s, me, s.cards[task.card]) : 0;
    // Someone is about to lose their last character: nearly always worth answering.
    case 'specialInitiative': return m.cards.length ? 10 - worth(s.cards[m.cards[0]]) / 5 : 0;
    case 'surrender': return abilityOf(defOf(s.cards[m.cards[0]]).text)?.drawIfRescued ? 1 : 0;
    case 'keepWeapon':
    case 'choice': return m.then.reduce((sum, t) => sum + glanceTask(s, me, t), 0);
  }
}

/** How the instincts weigh things. */
export const T = {
  putDown: 20,
  pile: 9,
  pileCovenant: -5,
  equip: 12,
  artifact: 15,
  covenantFromHand: -5,
  covenant: 8,
  lateTerritoryClass: 6,
  territoryClass: -1,
  next: 3,
  attackSoul: 6,
  attackNoSoul: 2,
  attackPower: 0.1667,
  attackSupport: 1,
  blockNoSoul: -3,
  block: -3,
  blockKills: 4,
  blockLives: 4,
  blockSupport: 1.5,
  blockProtected: 5,
  blockNegates: 2,
  blockWorth: 0,
  sonOfGod: -3,
  dominantEarly: 1,
  dominantIdle: -2,
  dominantLosing: 6,
  negateUsed: 6,
  negateIdle: 1,
  removeTurns: 7,
  bounce: 0,
  remove: 5,
  other: 1,
  removeEnhancements: 2,
  removeAll: 9,
  spear: 7,
  theirHand: 6,
  band: 4,
  draw: 2,
  wins: 4,
  turned: 0,
  cost: 1.5,
};

function glanceTurn(s: GameState, me: Player, task?: Task): number {
  if (task?.t !== 'game') return 0;
  const { step } = task;
  switch (step.do) {
    case 'put': {
      const c = s.cards[step.id];
      if (step.to === 'territory') return T.putDown + worth(c);
      // A Covenant or Curse does more in battle than in the Artifact pile.
      return defOf(c).kind === 'artifact' ? T.pile : T.pileCovenant;
    }
    case 'equip': return T.equip;
    case 'artifact': return defOf(s.cards[step.id]).kind === 'artifact' ? T.artifact : s.cards[step.id].zone === 'hand' ? T.covenantFromHand : T.covenant;
    case 'territoryClass': return s.game.stage === 'discard' ? T.lateTerritoryClass : T.territoryClass;
    case 'discard': return handOf(s, me).length > 8 ? 4 - worth(s.cards[step.id]) / 10 : -10;
    case 'next': return T.next;
    default: return 0;
  }
}

/** Cards in hand this character could use on this side of the battle. */
function support(s: BattleState, c: Card, good: boolean): number {
  return handOf(s, c.owner).filter((e) => {
    const def = defOf(e);
    return def.kind === 'enhancement' && (good ? def.goodUse : def.evilUse) && sharesBrigade(c, e);
  }).length;
}

function glanceAttack(s: BattleState, me: Player, hero: Card): number {
  const [strength, toughness] = defOf(hero).good;
  const souls = s.cards.some((c) => c.zone === 'bondage' && c.owner !== me);
  return (souls ? T.attackSoul : T.attackNoSoul) + (strength + toughness) * T.attackPower + T.attackSupport * Math.min(4, support(s, hero, true));
}

function glanceBlock(s: BattleState, me: Player, blocker: Card): number {
  if (!s.cards.some((c) => c.zone === 'bondage' && c.owner === me)) return T.blockNoSoul;
  const heroes = numbersOf(s, s.active);
  const [strength, toughness] = defOf(blocker).evil;
  const ability = abilityOf(defOf(blocker).text);
  const lone = charactersOf(s, s.active).length === 1;
  return T.block + (strength >= heroes.toughness ? T.blockKills : 0) + (toughness > heroes.strength ? T.blockLives : 0) +
    T.blockSupport * Math.min(4, support(s, blocker, false)) + (ability?.protectFromLoneHeroes && lone ? T.blockProtected : 0) +
    (ability?.effects?.[0]?.do === 'negate' ? T.blockNegates : 0) - T.blockWorth * worth(blocker);
}

function glanceDominant(s: BattleState, me: Player, c: Card): number {
  // Nothing can stop Son of God, so it keeps until it is the winning soul.
  if (isSonOfGod(c)) return soulsRescuedBy(s, me) >= SOULS_TO_WIN - 1 ? 100 : T.sonOfGod;
  const fighting = charactersOf(s, 0).length > 0 && charactersOf(s, 1).length > 0;
  if (!fighting) return defOf(c).align === 'evil' && s.active !== me && charactersOf(s, s.active).length ? T.dominantEarly : T.dominantIdle;
  const { attackerBeaten, defenderBeaten } = standing(s);
  const losing = me === s.active ? !defenderBeaten : defenderBeaten || !attackerBeaten;
  return losing && (defOf(c).align === 'good' || me !== s.active) ? T.dominantLosing : T.dominantIdle;
}

/** What an Enhancement's first effect could do right now. */
function glanceEnhancement(s: BattleState, me: Player, c: Card): number {
  const good = me === s.active;
  const theirs = s.cards.filter((x) => x.zone === 'battle' && x.side !== me);
  const [strength, toughness] = good ? defOf(c).good : defOf(c).evil;
  const mine = numbersOf(s, me);
  const their = numbersOf(s, other(me));
  /** With one of them gone, the rest would no longer beat us. */
  const turnsIt = theirs.filter(isCharacter).some((x, _, all) => {
    const [strong, tough] = good ? defOf(x).evil : defOf(x).good;
    return all.length === 1 || mine.toughness + toughness > their.strength - strong || mine.strength + strength >= their.toughness - tough;
  });
  const reach = (e: Effect): number => {
    switch (e.do) {
      case 'choose': return Math.max(...e.options.map(reach));
      case 'negate': return Math.max(0, ...theirs.map((x) => (isNegated(s, x.id) ? 0 : x.changes.length ? T.negateUsed : T.negateIdle)));
      case 'remove': return e.where === 'play' && theirs.some(isCharacter) ? (turnsIt ? T.removeTurns : e.to === 'hand' ? T.bounce : T.remove) : T.other;
      case 'removeAll': return e.what.every((m) => m.types?.includes('Enhancement')) ? theirs.filter((x) => !isCharacter(x)).length * T.removeEnhancements : T.removeAll;
      case 'discardSelfToDiscard': return T.spear;
      case 'opponentHand': return T.theirHand;
      case 'band': return T.band;
      case 'draw': return T.draw;
      default: return T.other;
    }
  };
  const effects = abilityOf(defOf(c).text)?.effects ?? [];
  const turned = mine.toughness + toughness > their.strength;
  const wins = mine.strength + strength >= their.toughness && mine.toughness + toughness > their.strength;
  return Math.max(0, ...effects.map(reach)) + (wins ? T.wins : 0) + (turned ? T.turned : 0) - T.cost;
}

/** What a Lost Soul does for its owner when it is put in play or rescued. */
function gives(soul: Card): number {
  const ability = abilityOf(defOf(soul).text);
  if (ability?.drawIfRescued) return 2;
  const first = ability?.effects?.[0];
  const does = first?.do === 'choose' ? first.options[0].do : first?.do;
  return !does ? 0 : does === 'look' ? 1 : does === 'underdeckHandToDraw' ? 1.5 : 3;
}

/**
 * Whether another option does the same and hands the other player less. Of the
 * Lost Souls in their deck, one without an ability is best put in play, and an
 * Evil Character from their deck only helps them.
 */
function tooKind(s: GameState, m: Move): boolean {
  const { player: me, options } = s.decision!;
  const given = (o: Move) => {
    const t = o.then.find((x) => x.t === 'move');
    return t?.t === 'move' && s.cards[t.target].owner !== me && s.cards[t.target].zone === 'deck' ? { card: s.cards[t.target], zone: t.to.zone } : undefined;
  };
  const gift = given(m);
  if (gift?.zone === 'territory') return options.some((o) => o.label === 'Do nothing');
  return gift?.zone === 'bondage' && options.some((o) => {
    const less = given(o);
    return less?.zone === 'bondage' && gives(less.card) < gives(gift.card);
  });
}

/** Nothing can stop Son of God, so there is no hurry until it wins, or the game is about to end. */
const tooSoon = (s: GameState, m: Move) =>
  m.then.some((t) => t.t === 'playDominant' && isSonOfGod(s.cards[t.card])) &&
  soulsRescuedBy(s, s.decision!.player) < SOULS_TO_WIN - 1 && s.game.turn < s.game.turnLimit - 1;

/** One consequence of a choice an ability offers. */
function glanceTask(s: BattleState, me: Player, t: Task): number {
  const against = (id: number, value: number) => (s.cards[id].owner === me ? -value : value);
  switch (t.t) {
    case 'negate': {
      const c = s.cards[t.target];
      if (isNegated(s, c.id)) return t.discard ? against(c.id, 1) : 0;
      return against(c.id, 1 + (t.discard ? 2 : 0) + (c.zone === 'battle' ? 3 : 0) + 3 * c.changes.length);
    }
    case 'remove': return Array.isArray(t.targets)
      ? t.targets.reduce((sum, id) => sum + against(id, worth(s.cards[id]) * (s.cards[id].zone === 'battle' ? 1.5 : 1)), 0) : 8;
    case 'archerAnswer': return against(t.target, worth(s.cards[t.target]));
    case 'draw': return 4 * t.count;
    case 'peek': return 3;
    case 'look': return 1;
    case 'keepWeapon': return worth(s.cards[t.holder]);
    case 'top': return t.take === undefined ? 0 : worth(s.cards[t.take]);
    case 'enter': return worth(s.cards[t.card]);
    case 'exchange': return worth(s.cards[t.in]) - worth(s.cards[t.out]);
    case 'bandPick': return t.picked.reduce((sum, id) => sum + worth(s.cards[id]), 0) * (s.cards[t.card].side === me ? 1 : -1);
    case 'bandIn': return t.picked.reduce((sum, id) => sum + worth(s.cards[id]), 0);
    case 'move': {
      const c = s.cards[t.target];
      if (t.to.zone === 'hand') return worth(c);
      if (t.to.zone === 'bondage') return against(c.id, (me === s.active ? 9 : 4) - gives(c));
      if (t.to.zone === 'territory') return -4;
      if (t.to.zone === 'redeemed') return 20;
      // Going back into a deck: a loss from hand, a small gain from anywhere else.
      return c.zone === 'hand' ? -worth(c) / 2 : t.to.index === 0 ? worth(c) / 2 : 1;
    }
    default: return 0;
  }
}

/** Whose card a move negates or removes. */
function struck(s: GameState, m: Move): Player | undefined {
  const t = m.then.find((x) => x.t === 'negate' || x.t === 'remove');
  const id = t?.t === 'negate' ? t.target : t?.t === 'remove' && Array.isArray(t.targets) ? t.targets[0] : undefined;
  return id === undefined ? undefined : s.cards[id].owner;
}

/** A mistake no beginner makes: hitting an own card instead of the other player's, or throwing cards away. */
function hurtsItself(s: GameState, m: Move): boolean {
  const { player: me, options } = s.decision!;
  if (struck(s, m) === me) return options.some((o) => struck(s, o) === other(me));
  return m.then.some((t) => t.t === 'game' && t.step.do === 'discard') && options.at(-1)!.cards.length === 0;
}

/** Mostly the best-looking option, now and then another, so play-outs differ. */
export function quickMove(s: GameState, random: Random, wander = 0.1): number {
  const { options } = s.decision!;
  if (options.length === 1) return 0;
  if (random() < wander) {
    const i = Math.floor(random() * options.length);
    if (!hurtsItself(s, options[i])) return i;
  }
  let best = 0;
  let bestScore = -Infinity;
  options.forEach((m, i) => {
    const score = glance(s, m) + random() * 2;
    if (score > bestScore) [best, bestScore] = [i, score];
  });
  return best;
}

/**
 * The Easy level: first glances, and a third of its moves at random. It keeps
 * Son of God for its own turn: a new player does not see a score coming in theirs.
 */
export function easyMove(s: GameState, random: Random): number {
  const { options, player } = s.decision!;
  const i = quickMove(s, random, 0.35);
  const scores = s.active !== player && options[i].then.some((t) => t.t === 'playDominant' && isSonOfGod(s.cards[t.card]));
  // Not playing one is always the last option.
  return scores ? options.length - 1 : i;
}

// ─── Planning ───────────────────────────────────────────────────────

/** Written out, because this runs for every card of every play-out and a spread is slower. */
const copyCard = (c: Card): Card => ({
  id: c.id, name: c.name, deck: c.deck, owner: c.owner, zone: c.zone, side: c.side,
  equippedTo: c.equippedTo, shown: c.shown, movedAt: c.movedAt, entered: c.entered, used: c.used, negated: c.negated,
  negatedBy: c.negatedBy.slice(), changes: c.changes.slice(), undone: c.undone.slice(), stopped: c.stopped.slice(),
});

/** A quick copy to play on. Tasks and changes are never altered once made, so those can be shared. */
function copyGame(s: GameState): GameState {
  return {
    ...s,
    game: { ...s.game },
    cards: s.cards.map(copyCard),
    decks: [[...s.decks[0]], [...s.decks[1]]],
    tasks: [...s.tasks],
    dominantOffers: [...s.dominantOffers],
    log: [],
  };
}

/** A copy of the game with everything `me` cannot see dealt out again at random. */
export function imagine(s: GameState, me: Player, random: Random): GameState {
  const copy = copyGame(s);
  copy.random = Math.floor(random() * 2 ** 31);
  // An option can name a card only if the player choosing may see it. A card in hand can be known from before.
  const seen = new Set(s.decision?.options.flatMap((m) => m.cards));
  for (const c of s.cards) if (c.shown && c.owner !== me) seen.add(c.id);
  const deal = (hidden: Card[]) => {
    // Sorted first, so not even the order they really lie in can reach the result.
    const names = hidden.map((c) => ({ name: c.name, deck: c.deck })).sort((x, y) => (x.name < y.name ? -1 : 1));
    for (let i = names.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [names[i], names[j]] = [names[j], names[i]];
    }
    // Fussiest places first: a pile holds only Artifacts, and a hand never holds a Lost Soul.
    const fits = (c: Card, n: (typeof names)[number]) => {
      const def = defOf({ ...c, ...n });
      return c.zone === 'pile' ? def.artifactUse : c.zone === 'deck' || def.kind !== 'lostSoul';
    };
    const order = { pile: 0, hand: 1 } as Record<string, number>;
    for (const c of [...hidden].sort((a, b) => (order[a.zone] ?? 2) - (order[b.zone] ?? 2))) {
      Object.assign(c, names.splice(names.findIndex((n) => fits(c, n)), 1)[0]);
    }
  };
  const them = other(me);
  deal(copy.cards.filter((c) => c.owner === them && ['hand', 'deck', 'pile'].includes(c.zone) && !seen.has(c.id)));
  deal(copy.cards.filter((c) => c.owner === me && c.zone === 'deck' && !seen.has(c.id)));
  return copy;
}

/** How likely `me` is to win from here, 0 to 1, without playing on. */
export function outlook(s: GameState, me: Player): number {
  if (s.game.winner !== undefined) return s.game.winner === me ? 1 : s.game.winner === 'tie' ? 0.5 : 0;
  return chanceOf(s, me);
}

export interface Thinking {
  /** How many times to play on, over all the options together. */
  playouts?: number;
  /** Stop after this long, even with play-outs left. */
  milliseconds?: number;
  /** How many more turns each play-out runs after this one. */
  turnsAhead?: number;
  random?: Random;
}

/** What came of the play-outs that went through one line of play. */
interface Line {
  runs: number;
  /** Their outlooks for the thinking player, added up. */
  total: number;
  /** By the label of the move that comes next. */
  next: Map<string, Line>;
}
const newLine = (): Line => ({ runs: 0, total: 0, next: new Map() });

/** How much a move that looks good, or was tried little, is tried again. */
const CURIOSITY = 0.6;
/** How far apart two moves have to look at a glance before one is hardly tried. */
const GLANCE_SPREAD = 3;

/**
 * The next move in a play-out: what did best for whoever chooses there, plus a
 * bonus for what looks good at a glance and was tried little (the PUCT rule of
 * tree search). The cards are dealt anew for every play-out, so a move counts
 * only while it is there to be made.
 */
function follow(s: GameState, line: Line, me: Player, random: Random): { index: number; next: Line } {
  const { options, player } = s.decision!;
  const looks = options.map((m) => (tooSoon(s, m) || tooKind(s, m) ? -Infinity : glance(s, m)));
  const top = Math.max(...looks);
  const shares = looks.map((look) => (top === -Infinity ? 1 : Math.exp((look - top) / GLANCE_SPREAD)));
  const bonus = CURIOSITY * Math.sqrt(line.runs) / shares.reduce((sum, share) => sum + share, 0);
  const soFar = line.total / line.runs;
  let index = 0;
  let bestScore = -Infinity;
  options.forEach((m, i) => {
    const tried = line.next.get(m.label);
    const runs = tried?.runs ?? 0;
    // Counted as if it had gone once like the rest, so one bad play-out does not rule it out.
    const chance = ((tried?.total ?? 0) + soFar) / (runs + 1);
    const score = (player === me ? chance : 1 - chance) + bonus * shares[i] / (1 + runs) + random() * 1e-6;
    if (score > bestScore) [index, bestScore] = [i, score];
  });
  const { label } = options[index];
  let next = line.next.get(label);
  if (!next) line.next.set(label, next = newLine());
  return { index, next };
}

/** Plays on until the end of turn `until`, and notes how it went. */
function playOut(s: GameState, start: Line, me: Player, until: number, random: Random) {
  const lines = [start];
  // Along what was tried before, and one move further.
  while (lines.at(-1)!.runs > 0 && s.decision && s.game.turn <= until) {
    if (s.decision.options.length === 1) {
      playGameInPlace(s, 0);
      continue;
    }
    const { index, next } = follow(s, lines.at(-1)!, me, random);
    playGameInPlace(s, index);
    lines.push(next);
  }
  while (s.decision && s.game.turn <= until) playGameInPlace(s, quickMove(s, random));
  const chance = outlook(s, me);
  for (const line of lines) {
    line.runs++;
    line.total += chance;
  }
}

/** At most this many options are worth testing; the rest look bad at a glance. */
const SHORTLIST = 12;

/**
 * Close calls go the way a person would expect: a Dominant is kept (Son of God
 * until it wins), an Enhancement is kept unless it helps, a card that would
 * clear a side is negated, a free card is taken, and of cards to negate or
 * remove it takes the other player's. Anything else has to be clearly better.
 */
const CLEARLY = 0.02;
function habit(s: GameState, m: Move): number {
  const { kind, player: me, options } = s.decision!;
  const nothing = (o: Move) => o.label === 'Do nothing';
  const freeCard = (o: Move) => o.then.some((t) =>
    t.t === 'draw' || (t.t === 'move' && t.to.zone === 'hand' && s.cards[t.target].owner === me && ['deck', 'reserve'].includes(s.cards[t.target].zone)));
  // Outside battle an Enhancement has to earn its place too.
  if (m.then.some((t) => t.t === 'game' && t.step.do === 'territoryClass')) return -CLEARLY;
  // So does a Covenant or Curse that leaves the hand: it does more in battle.
  if (m.then.some((t) => t.t === 'game' && (t.step.do === 'artifact' || (t.step.do === 'put' && t.step.to === 'pile'))
    && s.cards[t.step.id].zone === 'hand' && defOf(s.cards[t.step.id]).kind === 'enhancement')) return -CLEARLY;
  const expected = kind === 'dominant'
    ? m.then.every((t) => t.t !== 'playDominant' || (isSonOfGod(s.cards[t.card]) && soulsRescuedBy(s, me) >= SOULS_TO_WIN - 1))
    : kind === 'initiative' ? m.cards.length === 0
    // Nothing to rescue: a Hero is only risked for something else.
    : kind === 'attack' && !s.cards.some((c) => c.zone === 'bondage' && c.owner !== me) ? m.cards.length === 0
    : kind === 'specialInitiative' ? m.cards.length > 0
      : kind === 'choice' && ((freeCard(m) && options.every((o) => freeCard(o) || nothing(o)))
        || (struck(s, m) === other(me) && options.some((o) => struck(s, o) === me)));
  return expected ? CLEARLY : 0;
}

/** What everyone else does while we look for a way out: nothing they do not have to. */
const letItBe = (s: GameState) => (s.decision!.kind === 'surrender' || s.decision!.kind === 'choice' ? 0 : s.decision!.options.length - 1);

/**
 * Whether `me`, losing this battle, can still turn it with what they hold, even
 * if the other player answers nothing. `left` limits the search: past it, yes.
 */
function canTurn(s: GameState, me: Player, left: { looks: number }): boolean {
  if (left.looks-- <= 0) return true;
  const d = s.decision;
  if (!d || s.game.stage !== 'battle' || d.kind === 'surrender') {
    const lost = s.active === me ? 'defender' : 'attacker';
    return s.game.winner === me || (!!s.outcome && s.outcome.winner !== lost);
  }
  const after = (i: number) => {
    const copy = copyGame(s);
    playGameInPlace(copy, i);
    return canTurn(copy, me, left);
  };
  if (d.kind === 'initiative') {
    if (d.player !== me || !isLosing(s, me)) return true;
    return d.options.some((o, i) => o.cards.length > 0 && after(i));
  }
  return d.player === me ? d.options.some((_, i) => after(i)) : after(letItBe(s));
}

const isLosing = (s: BattleState, me: Player) => {
  const { attackerBeaten, defenderBeaten } = standing(s);
  return attackerBeaten !== defenderBeaten && (s.active === me ? attackerBeaten : defenderBeaten);
};

/** The game when the battle is over, if `me` plays nothing more. */
function leftAlone(s: GameState, me: Player): GameState {
  while (s.decision && s.game.stage === 'battle') {
    playGameInPlace(s, s.decision.kind === 'choice' && s.decision.player === me ? quickMove(s, () => 0.5, 0) : letItBe(s));
  }
  return s;
}

/**
 * Whether an Enhancement is there to negate or remove something, and nothing it
 * can reach is the other player's: their blocker is protected, say. Sending a
 * card back to hand from territory does them no harm.
 */
export function hitsNothing(s: BattleState, me: Player, c: Card): boolean {
  let strikes = false;
  const hits = (e: Effect): boolean => {
    if (e.do === 'choose') return e.options.map(hits).some(Boolean);
    const at = e.do === 'negate' ? negateTargets(s, c, e.what).filter((x) => x.zone === 'battle' && !isNegated(s, x.id))
      : e.do === 'remove' ? removeTargets(s, c, e.what, e.where).filter((x) => e.to !== 'hand' || x.zone === 'battle')
        : e.do === 'discardSelfToDiscard' ? removeTargets(s, c, e.what, 'play')
          : e.do === 'removeAll' ? removeTargets(s, c, e.what, 'play').filter((x) => x.zone === 'battle') : undefined;
    if (!at) return false;
    strikes = true;
    return at.some((x) => x.owner !== me);
  };
  const reaches = (abilityOf(defOf(c).text)?.effects ?? []).map(hits).some(Boolean);
  return strikes && !reaches;
}

/**
 * The options worth thinking about when it is `me` to play an Enhancement or
 * pass. One that hits nothing is kept for a battle where it does, unless its
 * numbers win this one. In a battle `me` is losing, an Enhancement also has to be
 * part of a way to turn it, or leave them better off by itself than letting it
 * end, or it is wasted.
 */
function notWasted(s: GameState, me: Player, random: Random): number[] {
  const { options } = s.decision!;
  const all = options.map((_, i) => i);
  if (s.decision!.kind !== 'initiative') return all;
  const worlds = Array.from({ length: 3 }, () => imagine(s, me, random));
  const next = (i: number) => worlds.map((w) => {
    const copy = copyGame(w);
    playGameInPlace(copy, i);
    return copy;
  });
  const wins = (i: number) => next(i).every((w) => leftAlone(w, me).outcome?.winner === (s.active === me ? 'attacker' : 'defender'));
  const useful = all.filter((i) => options[i].cards.length === 0 || !hitsNothing(s, me, s.cards[options[i].cards[0]]) || (wins(i) && !wins(options.length - 1)));
  if (!isLosing(s, me)) return useful;
  const total = (of: GameState[]) => of.reduce((sum, w) => sum + outlook(leftAlone(w, me), me), 0);
  const nothing = total(next(options.length - 1));
  return useful.filter((i) => options[i].cards.length === 0
    || next(i).some((w) => canTurn(w, me, { looks: 150 }))
    || total(next(i)) > nothing + worlds.length * CLEARLY);
}

/** The AI's move: an index into `state.decision.options`. */
export function chooseMove(
  s: GameState,
  { playouts = 400, milliseconds = Infinity, turnsAhead = 0, random = Math.random }: Thinking = {},
): number {
  const { player: me, options, kind } = s.decision!;
  if (options.length === 1) return 0;
  // At random for now. Between two quick players, whoever went second won 56% of 7,929 games.
  if (kind === 'first') return random() < 0.5 ? 0 : 1;
  // Seeing the other hand costs nothing, and playing on cannot show what it is worth.
  const look = options.findIndex((m) => m.then.some((t) => t.t === 'look'));
  if (look >= 0 && options.every((m) => /^(Look at|Do nothing)/.test(m.label))) return look;
  const start = Date.now();
  const worthwhile = notWasted(s, me, random);
  if (worthwhile.length === 1) return worthwhile[0];
  let field = options
    .map((m, index) => ({ index, glance: glance(s, m), habit: habit(s, m), ...newLine() }))
    .filter((o) => worthwhile.includes(o.index) && !tooKind(s, options[o.index]) && !tooSoon(s, options[o.index]))
    .sort((a, b) => b.glance - a.glance)
    .slice(0, SHORTLIST);
  const average = (o: (typeof field)[number]) => {
    const chance = o.total / Math.max(1, o.runs);
    // Far ahead or far behind, every move changes the chance only a little.
    // On a slow phone few play-outs fit in the time, and luck alone makes bigger gaps.
    return chance + o.habit * 4 * chance * (1 - chance) * Math.max(1, 10 / Math.sqrt(Math.max(1, o.runs)));
  };
  // Test every option equally, drop the worse half, and spend the same again on what is left.
  const rounds = Math.ceil(Math.log2(field.length));
  for (let round = 0; round < rounds; round++) {
    const stopAt = start + (milliseconds * (round + 1)) / rounds;
    const each = Math.max(1, Math.round(playouts / rounds / field.length));
    for (let i = 0; i < each && (i === 0 || Date.now() < stopAt); i++) {
      // Every option is tested against the same imagined cards, so luck does not decide between them.
      const world = imagine(s, me, random);
      for (const o of field) {
        const copy = copyGame(world);
        playGameInPlace(copy, o.index);
        playOut(copy, o, me, s.game.turn + turnsAhead, random);
      }
    }
    field.sort((a, b) => average(b) - average(a) || b.glance - a.glance);
    field = field.slice(0, Math.ceil(field.length / 2));
  }
  return field[0].index;
}
