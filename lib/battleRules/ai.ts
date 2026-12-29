/**
 * The AI opponent for the K and L starter decks.
 *
 * It never sees anything a person in its seat would not. Before thinking, it
 * reshuffles every card hidden from it (the other hand and deck, face-down
 * Artifacts, and the order of its own deck), so it plans against hands that
 * COULD be there. Cards in the other hand that it has been shown stay known. For each legal move it then plays the game on many times with
 * quick instincts for both players, and picks the move that turns out best.
 *
 *  - `quickMove` is the instincts: one cheap look at the options, no planning.
 *  - `chooseMove` is the AI: it tests the options by playing on.
 */

import { abilityOf, type Effect } from './abilities';
import {
  charactersOf, defOf, handOf, isCharacter, isNegated, negateTargets, numbersOf, other, removeTargets, sharesBrigade, standing,
  type BattleState, type Card, type Move, type Player, type Task,
} from './engine';
import { playGameInPlace, soulsRescuedBy, SOULS_TO_WIN, type GameState } from './game';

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
      case 'removeAll': return e.what.kind === 'enhancement' ? theirs.filter((x) => !isCharacter(x)).length * T.removeEnhancements : T.removeAll;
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

/**
 * Whether a move breaks a habit that wins games. Found by playing instincts with
 * a habit against the same ones without, 57 rules over 160,000 games: these five
 * together won 65%, and taking out any one of them lowered that. Only play-outs
 * use them. Forced on the AI's own moves they did not help: it finds them itself.
 */
function breaksHabit(s: GameState, m: Move): boolean {
  const { player: me, kind, options } = s.decision!;
  const does = (o: Move, what: Task['t']) => o.then.some((t) => t.t === what);
  switch (kind) {
    // Block whenever there is a Lost Soul to lose, and keep playing Enhancements while there are any.
    case 'block': return m.cards.length === 0 && s.cards.some((c) => c.zone === 'bondage' && c.owner === me);
    case 'initiative': return m.cards.length === 0;
    // Another character in battle beats another card in hand.
    case 'choice': return !does(m, 'bandPick') && options.some((o) => does(o, 'bandPick')) && options.some((o) => does(o, 'draw'));
    case 'turn': return m.then.some((t) => t.t === 'game' && (
      // Enhancements are for battle.
      t.step.do === 'territoryClass'
      // Characters stay in hand, until after the battle there are too many cards to keep.
      || (t.step.do === 'put' && isCharacter(s.cards[t.step.id]) && (s.game.stage === 'preparation' || handOf(s, me).length <= 8))));
    default: return false;
  }
}

/** Mostly the best-looking option, now and then another, so play-outs differ. With `habits`, only options that keep to them. */
export function quickMove(s: GameState, random: Random, wander = 0.1, habits = false): number {
  const { options } = s.decision!;
  if (options.length === 1) return 0;
  const broken = habits ? options.map((m) => breaksHabit(s, m)) : [];
  const allBroken = broken.every(Boolean);
  if (random() < wander) {
    const i = Math.floor(random() * options.length);
    if (!hurtsItself(s, options[i]) && (allBroken || !broken[i])) return i;
  }
  let best = 0;
  let bestScore = -Infinity;
  options.forEach((m, i) => {
    if (broken[i] && !allBroken) return;
    const score = glance(s, m) + random() * 2;
    if (score > bestScore) [best, bestScore] = [i, score];
  });
  return best;
}

// ─── Planning ───────────────────────────────────────────────────────

/** A quick copy to play on. Tasks and changes are never altered once made, so those can be shared. */
function copyGame(s: GameState): GameState {
  return {
    ...s,
    game: { ...s.game },
    cards: s.cards.map((c) => ({
      ...c, negatedBy: [...c.negatedBy], changes: [...c.changes], undone: [...c.undone], stopped: [...c.stopped],
    })),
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

/**
 * What each thing is worth on the way to winning, in log-odds: about 0.95 for a
 * rescued Lost Soul, and a quarter of that for a card in hand. Fitted to who won
 * tens of thousands of games the AI played against itself, not guessed. Only
 * `faceUpCovenant` is set by hand: a Covenant or Curse in play as an Artifact is
 * worth less than in hand, where it can still negate and discard a card in battle.
 */
const VALUE = {
  soul: 0.949, sonOfGod: 0.433, goodDominant: 0.525, evilDominant: 0.366,
  heroInHand: 0.231, evilInHand: 0.204, goodEnhancement: 0.224, evilEnhancement: 0.259, otherInHand: 0.527,
  hero: 0.088, heroPower: 0.0078, evil: 0.004, evilPower: 0.0115, weapon: 0.034, artifact: 0.517, faceUpCovenant: 0.1, fortress: 0.326,
  cardInDeck: 0.119, soulToRescue: 0.412, moreSouls: -0.056,
};

function standingOf(s: BattleState, p: Player): number {
  let total = 0;
  let open = 0;
  for (const c of s.cards) {
    if (c.zone === 'bondage' && c.owner !== p) open++;
    if (c.zone === 'redeemed' && c.side === p) total += VALUE.soul;
    if (c.owner !== p) continue;
    const def = defOf(c);
    if (c.zone === 'deck') total += VALUE.cardInDeck;
    else if (c.zone === 'hand') {
      if (def.kind === 'dominant') total += isSonOfGod(c) ? VALUE.sonOfGod : def.align === 'good' ? VALUE.goodDominant : VALUE.evilDominant;
      else if (def.kind === 'hero') total += VALUE.heroInHand;
      else if (def.kind === 'evilCharacter') total += VALUE.evilInHand;
      else if (def.kind === 'enhancement') total += (def.goodUse ? VALUE.goodEnhancement : 0) + (def.evilUse ? VALUE.evilEnhancement : 0);
      else total += VALUE.otherInHand;
    } else if (c.zone === 'territory') {
      const power = def.good[0] + def.good[1];
      if (def.kind === 'hero') total += VALUE.hero + VALUE.heroPower * power;
      else if (def.kind === 'evilCharacter') total += VALUE.evil + VALUE.evilPower * power;
      else if (c.equippedTo !== undefined) total += VALUE.weapon;
      else total += def.kind === 'fortress' ? VALUE.fortress : def.kind === 'artifact' ? VALUE.artifact : VALUE.faceUpCovenant;
    }
  }
  return total + (open > 0 ? VALUE.soulToRescue : 0) + VALUE.moreSouls * Math.min(Math.max(0, open - 1), 3);
}

/** How likely `me` is to win from here, 0 to 1, without playing on. */
export function outlook(s: GameState, me: Player): number {
  if (s.game.winner !== undefined) return s.game.winner === me ? 1 : s.game.winner === 'tie' ? 0.5 : 0;
  return 1 / (1 + Math.exp(standingOf(s, other(me)) - standingOf(s, me)));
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
    playGameInPlace(s, s.decision.kind === 'choice' && s.decision.player === me ? quickMove(s, () => 0.5, 0, true) : letItBe(s));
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
    .map((m, index) => ({ index, glance: glance(s, m), habit: habit(s, m), total: 0, runs: 0 }))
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
        while (copy.decision && copy.game.turn <= s.game.turn + turnsAhead) playGameInPlace(copy, quickMove(copy, random, 0.1, true));
        o.total += outlook(copy, me);
        o.runs++;
      }
    }
    field.sort((a, b) => average(b) - average(a) || b.glance - a.glance);
    field = field.slice(0, Math.ceil(field.length / 2));
  }
  return field[0].index;
}
