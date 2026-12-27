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
  charactersOf, defOf, handOf, isCharacter, isNegated, numbersOf, other, sharesBrigade, standing,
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

function glanceTurn(s: GameState, me: Player, task?: Task): number {
  if (task?.t !== 'game') return 0;
  const { step } = task;
  switch (step.do) {
    case 'put': {
      const c = s.cards[step.id];
      if (step.to === 'territory') return 20 + worth(c);
      // A Covenant or Curse does more in battle than in the Artifact pile.
      return defOf(c).kind === 'artifact' ? 9 : -5;
    }
    case 'equip': return 12;
    case 'artifact': return defOf(s.cards[step.id]).kind === 'artifact' ? 15 : s.cards[step.id].zone === 'hand' ? -5 : 8;
    case 'territoryClass': return s.game.stage === 'discard' ? 6 : -1;
    case 'discard': return handOf(s, me).length > 8 ? 4 - worth(s.cards[step.id]) / 10 : -10;
    case 'next': return 3;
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
  return (souls ? 6 : 2) + (strength + toughness) / 6 + Math.min(4, support(s, hero, true));
}

function glanceBlock(s: BattleState, me: Player, blocker: Card): number {
  if (!s.cards.some((c) => c.zone === 'bondage' && c.owner === me)) return -3;
  const heroes = numbersOf(s, s.active);
  const [strength, toughness] = defOf(blocker).evil;
  const ability = abilityOf(defOf(blocker).text);
  const lone = charactersOf(s, s.active).length === 1;
  return -3 + (strength >= heroes.toughness ? 4 : 0) + (toughness > heroes.strength ? 4 : 0) +
    1.5 * Math.min(4, support(s, blocker, false)) + (ability?.protectFromLoneHeroes && lone ? 5 : 0) +
    (ability?.effects?.[0]?.do === 'negate' ? 2 : 0);
}

function glanceDominant(s: BattleState, me: Player, c: Card): number {
  // Nothing can stop Son of God, so it keeps until it is the winning soul.
  if (isSonOfGod(c)) return soulsRescuedBy(s, me) >= SOULS_TO_WIN - 1 ? 100 : -3;
  const fighting = charactersOf(s, 0).length > 0 && charactersOf(s, 1).length > 0;
  if (!fighting) return defOf(c).align === 'evil' && s.active !== me && charactersOf(s, s.active).length ? 1 : -2;
  const { attackerBeaten, defenderBeaten } = standing(s);
  const losing = me === s.active ? !defenderBeaten : defenderBeaten || !attackerBeaten;
  return losing && (defOf(c).align === 'good' || me !== s.active) ? 6 : -2;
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
      case 'negate': return Math.max(0, ...theirs.map((x) => (isNegated(s, x.id) ? 0 : x.changes.length ? 6 : 1)));
      case 'remove': return e.where === 'play' && theirs.some(isCharacter) ? (turnsIt ? 7 : e.to === 'hand' ? 0 : 5) : 1;
      case 'removeAll': return e.what.kind === 'enhancement' ? theirs.filter((x) => !isCharacter(x)).length * 2 : 9;
      case 'discardSelfToDiscard': return 7;
      case 'opponentHand': return 6;
      case 'band': return 4;
      case 'draw': return 2;
      default: return 1;
    }
  };
  const effects = abilityOf(defOf(c).text)?.effects ?? [];
  const wins = mine.strength + strength >= their.toughness && mine.toughness + toughness > their.strength;
  return Math.max(0, ...effects.map(reach)) + (wins ? 4 : 0) - 1.5;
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

/** Mostly the best-looking option, now and then another, so play-outs differ. */
export function quickMove(s: GameState, random: Random, wander = 0.1): number {
  const { options } = s.decision!;
  if (options.length === 1) return 0;
  if (random() < wander) return Math.floor(random() * options.length);
  let best = 0;
  let bestScore = -Infinity;
  options.forEach((m, i) => {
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

/** How likely `me` is to win from here, 0 to 1, without playing on. */
export function outlook(s: GameState, me: Player): number {
  if (s.game.winner !== undefined) return s.game.winner === me ? 1 : s.game.winner === 'tie' ? 0.5 : 0;
  const side = (p: Player) => {
    let total = 0;
    let free = 0;
    for (const c of s.cards) {
      if (c.zone === 'bondage' && c.owner !== p) free++;
      if (c.zone === 'redeemed' && c.side === p) total += 1;
      if (c.owner !== p) continue;
      // Son of God is a soul already, whenever it is needed. The other Dominants are worth saving for a battle.
      // A character fights from hand as well as from territory, so one bounced is hardly lost.
      if (c.zone === 'hand') total += isSonOfGod(c) ? 1 : defOf(c).kind === 'dominant' ? 0.2 : isCharacter(c) ? 0.01 + worth(c) / 100 : 0.07;
      if (c.zone === 'territory') total += isCharacter(c) ? 0.03 + worth(c) / 100 : 0.05;
    }
    return total + 0.15 * Math.min(free, 3);
  };
  return 1 / (1 + Math.exp(-1.2 * (side(me) - side(other(me)))));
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
 * clear a side is negated, and a free card is taken. Anything else has to be
 * clearly better.
 */
const CLEARLY = 0.02;
function habit(s: GameState, m: Move): number {
  const { kind, player: me, options } = s.decision!;
  const nothing = (o: Move) => o.label === 'Do nothing';
  const freeCard = (o: Move) => o.then.some((t) =>
    t.t === 'draw' || (t.t === 'move' && t.to.zone === 'hand' && s.cards[t.target].owner === me && ['deck', 'reserve'].includes(s.cards[t.target].zone)));
  const expected = kind === 'dominant'
    ? m.then.every((t) => t.t !== 'playDominant' || (isSonOfGod(s.cards[t.card]) && soulsRescuedBy(s, me) >= SOULS_TO_WIN - 1))
    : kind === 'initiative' ? m.cards.length === 0
    : kind === 'specialInitiative' ? m.cards.length > 0
      : kind === 'choice' && freeCard(m) && options.every((o) => freeCard(o) || nothing(o));
  return expected ? CLEARLY : 0;
}

/** The AI's move: an index into `state.decision.options`. */
export function chooseMove(
  s: GameState,
  { playouts = 400, milliseconds = Infinity, turnsAhead = 0, random = Math.random }: Thinking = {},
): number {
  const { player: me, options } = s.decision!;
  if (options.length === 1) return 0;
  // Seeing the other hand costs nothing, and playing on cannot show what it is worth.
  const look = options.findIndex((m) => m.then.some((t) => t.t === 'look'));
  if (look >= 0 && options.every((m) => /^(Look at|Do nothing)/.test(m.label))) return look;
  const start = Date.now();
  let field = options
    .map((m, index) => ({ index, glance: glance(s, m), habit: habit(s, m), total: 0, runs: 0 }))
    .filter((o) => !tooKind(s, options[o.index]) && !tooSoon(s, options[o.index]))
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
        while (copy.decision && copy.game.turn <= s.game.turn + turnsAhead) playGameInPlace(copy, quickMove(copy, random));
        o.total += outlook(copy, me);
        o.runs++;
      }
    }
    field.sort((a, b) => average(b) - average(a) || b.glance - a.glance);
    field = field.slice(0, Math.ceil(field.length / 2));
  }
  return field[0].index;
}
