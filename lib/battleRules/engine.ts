/**
 * The rules for one battle between K and L starter deck cards. `game.ts` plays
 * whole games with these same pieces.
 *
 * Pure: no screen, server, clock or Math.random. A battle is a plain object.
 * `state.decision` says who has to choose and lists every legal move;
 * `play(state, i)` makes one and returns a new state. An AI, a test or a
 * screen all drive it the same way.
 *
 * Written from the REG (v11.1) and the rules lead's answers in the site's
 * `discord_ruling_messages` table. How negate works:
 *  - An ability finishes before anyone can answer it. The exception is special
 *    initiative: an ability about to take a player's last character out of
 *    battle waits while that player may play an Enhancement that negates it.
 *  - Negating a card reverses what its ability did, newest first, for cards
 *    that are still where the ability put them. It does not reach the
 *    abilities of characters it banded in.
 *  - A card negated before it is used never gets to use its ability this phase.
 *  - Negating a negate brings back whatever that negate reversed, right away: any
 *    special initiative that gives comes before the rest of the negating card.
 *    "Negate … Discard all …" then also discards what was played in it (the rules
 *    lead, asked by Tim, December 2026). It does so even when it was itself
 *    discarded in the meantime (also ruled), but not when it was negated.
 *  - Being negated never moves the negated card itself.
 *  - No K or L card prevents, or "cannot be prevented" or "negated". A deck that
 *    has one needs this too: an ongoing prevent stops a negate aimed at it,
 *    unless that negate cannot be prevented or cannot be negated.
 *  - Numbers are never negated.
 */

import { abilityOf, type Effect, type Filter, type Pile, type RemoveTo } from './abilities';
import { cardDef, starterCard, type Align, type CardDef, type DeckId, type Kind } from './cards';

/** A seat. `state.active` attacks with Heroes, the other defends with Evil Characters. */
export type Player = 0 | 1;
export type Zone = 'hand' | 'territory' | 'battle' | 'deck' | 'reserve' | 'discard' | 'bondage' | 'redeemed'
  /** Face-down Artifacts. An active one is in 'territory'. */
  | 'pile'
  /** On the table until its ability ends: a Dominant, or an Enhancement played outside battle. No ability can touch it. */
  | 'played'
  /** Not a card: what an earlier play of a card did. See `playAfresh`. */
  | 'past';

interface Place {
  zone: Zone;
  /** Whose side of the battle, or whose Land of Redemption. The owner's everywhere else. */
  side: Player;
  /** Position in the deck (0 is the top) for a card that came off or went into it. */
  index?: number;
  /** The deck was searched, so a card going back is shuffled in. */
  searched?: boolean;
}

type Change =
  | { kind: 'move'; card: number; from: Place; to: Place; at: number; band?: boolean }
  | { kind: 'negate'; card: number };

export interface Card {
  id: number;
  name: string;
  deck: DeckId;
  owner: Player;
  zone: Zone;
  side: Player;
  /** Weapon: the character carrying it. */
  equippedTo?: number;
  /** In hand, and the other player knows it: they looked, or saw where it came from. */
  shown?: boolean;
  /** When the card last moved, so a reversal can tell whether it is still in place. */
  movedAt: number;
  /** Has entered battle this turn. A unique character may do so once. */
  entered: boolean;
  /** Its ability has activated and was not prevented. */
  used: boolean;
  /** Negated right now. */
  negated: boolean;
  /** Cards that negated this one. It is negated while any of them is not. */
  negatedBy: number[];
  /** What its ability has done, oldest first. */
  changes: Change[];
  /** What a negate reversed, and would come back if the negate were negated. */
  undone: Change[];
  /** Parts of its ability a negate stopped before they happened. */
  stopped: Task[];
}

/** One move out of `options`. `cards` names the cards it is about, for an AI or a screen. */
export interface Move {
  label: string;
  cards: number[];
  then: Task[];
}

export interface Decision {
  player: Player;
  /** 'first' is the choice of who takes the first turn. */
  kind: 'first' | 'turn' | 'attack' | 'block' | 'dominant' | 'initiative' | 'specialInitiative' | 'choice' | 'keepWeapon' | 'surrender';
  prompt: string;
  options: Move[];
  /** The card whose ability asks, when one does. */
  source?: number;
}

export type Task =
  | { t: 'activate'; card: number }
  | { t: 'effects'; card: number; effects: Effect[]; target?: number }
  /** An ability that starts with "If [something happens]", and that did. Without `effects`, it is all the card's. */
  | { t: 'triggered'; card: number; effects?: Effect[] }
  /** The abilities of characters that came in together, one after another as their player chooses. */
  | { t: 'order'; cards: number[] }
  /** The ability of a card in 'played' has ended. */
  | { t: 'putAway'; card: number }
  | { t: 'negate'; card: number; target: number; discard?: true }
  /** What negated `card` is gone, so its abilities start again. `chain` is as in `turnOff`. */
  | { t: 'reactivate'; card: number; chain: number[]; inPlay: boolean }
  | { t: 'remove'; card: number; targets: number[] | Filter; to: RemoveTo; asked?: true }
  /** Characters leaving battle because a band or a discard was reversed or restored. */
  | { t: 'leave'; card: number; owner: number; changes: Change[]; restoring: boolean; asked?: true }
  | { t: 'move'; card: number; target: number; to: Place }
  | { t: 'bandPick'; card: number; what: Filter; left: number; picked: number[] }
  | { t: 'bandIn'; card: number; picked: number[] }
  | { t: 'exchange'; card: number; out: number; in: number }
  | { t: 'peek'; card: number; look: number; what: Filter }
  | { t: 'top'; card: number; look: number; take?: number }
  | { t: 'archerAnswer'; card: number; target: number }
  | { t: 'draw'; card: number; count: number }
  /** Look at the other player's hand. */
  | { t: 'look'; card: number }
  /** `added` by a Dominant. */
  | { t: 'enter'; card: number; side: Player; added?: true }
  | { t: 'loneAttack' }
  | { t: 'playEnhancement'; card: number; target?: number }
  | { t: 'playDominant'; card: number }
  | { t: 'pass' }
  | { t: 'noDominant' }
  | { t: 'noBlock' }
  | { t: 'log'; line: string }
  | { t: 'keepWeapon'; weapon: number; holder: number }
  /** The battle is decided: weapons, then everyone goes home. */
  | { t: 'settle'; rescued: boolean }
  | { t: 'surrender'; card: number }
  /** A step of a whole game, carried out by game.ts. */
  | { t: 'game'; step: GameStep };

export type GameStep =
  | { do: 'put'; id: number; to: 'territory' | 'pile' }
  | { do: 'equip'; id: number; holder: number }
  | { do: 'territoryClass'; id: number }
  | { do: 'artifact'; id: number }
  | { do: 'discard'; id: number }
  | { do: 'beginBattle' }
  /** This player takes the first turn. `souls` are the Lost Souls in each opening hand, whose abilities wait for that. */
  | { do: 'first'; player: Player; souls: [Task[], Task[]] }
  | { do: 'next'; stage: GameInfo['stage'] };

/** Where a whole game is up to. */
export interface GameInfo {
  /** 1 for the first player's first turn, 2 for the other player's, and so on. */
  turn: number;
  stage: 'draw' | 'preparation' | 'attack' | 'battle' | 'discard' | 'over';
  /** Once a turn: a territory class Enhancement outside battle, and activating an Artifact. */
  playedTerritoryClass: boolean;
  activatedArtifact: boolean;
  /** The game stops after this many turns, for whoever has rescued more. */
  turnLimit: number;
  /** What each player rolled for the choice of who goes first. */
  roll?: [number, number];
  winner?: Player | 'tie';
  /** Nobody reached five Lost Souls. A tournament counts a timeout win for less than a full win. */
  timeout?: true;
  /** Which option was taken at every decision so far, to play the game again. */
  moves?: number[];
}

export interface Outcome {
  winner: 'attacker' | 'defender' | 'stalemate' | 'mutual destruction';
  /** The battle itself rescued a Lost Soul (Son of God is separate). */
  rescued: boolean;
}

export interface BattleState {
  /** The player whose turn it is. */
  active: Player;
  /** What the log calls each player. */
  names: [string, string];
  /** Only in a whole game. */
  game?: GameInfo;
  cards: Card[];
  /** Card ids, top first. */
  decks: [number[], number[]];
  phase: 'attack' | 'block' | 'fight' | 'ending' | 'done';
  /** Who still has to be offered a Dominant before play goes on, in order. */
  dominantOffers: Player[];
  /** Who played the last card in battle. Dominants are played in territory, so they do not count. */
  lastPlay: Player;
  passes: number;
  tasks: Task[];
  clock: number;
  random: number;
  decision?: Decision;
  outcome?: Outcome;
  log: string[];
  /** Told before each thing that happens. Never kept: see `playInSteps` in game.ts. */
  onStep?: (next?: 'restart' | 'ending') => void;
}

export interface SideSetup {
  hand?: string[];
  /** Characters, Fortresses and active Artifacts. "Goliath, Fear Bringer + Goliath's Spear" is carrying a weapon. */
  territory?: string[];
  /** Top card first. */
  deck?: string[];
  reserve?: string[];
  discard?: string[];
  /** Lost Souls in this player's Land of Bondage. */
  bondage?: string[];
}

/** A deck position past the end: the bottom. (A plain number so a battle survives JSON.) */
const BOTTOM = 999;

export const other = (p: Player): Player => (p === 0 ? 1 : 0);
export const defOf = (c: Pick<Card, 'name' | 'deck'>): CardDef => cardDef(c.deck, c.name);
export const isCharacter = (c: Card) => defOf(c).kind === 'hero' || defOf(c).kind === 'evilCharacter';
/** A unique character enters battle once a turn, a generic one as often as it is brought in. */
const mayEnter = (c: Card) => !c.entered || defOf(c).generic;
export const inPlay = (c: Card) => c.zone === 'battle' || c.zone === 'territory';

export function createBattle(attacker: SideSetup, defender: SideSetup, seed = 1): BattleState {
  const s: BattleState = {
    active: 0, names: ['The attacker', 'The defender'],
    cards: [], decks: [[], []], phase: 'attack', dominantOffers: [], lastPlay: 0, passes: 0,
    tasks: [], clock: 0, random: seed, log: [],
  };
  ([attacker, defender] as const).forEach((setup, i) => {
    const owner = i as Player;
    for (const zone of ['hand', 'deck', 'reserve', 'discard', 'bondage'] as const) {
      for (const name of setup[zone] ?? []) addCard(s, owner, name, zone);
    }
    for (const entry of setup.territory ?? []) {
      const [name, weapon] = entry.split(' + ');
      const holder = addCard(s, owner, name, 'territory');
      if (weapon) addCard(s, owner, weapon, 'territory').equippedTo = holder.id;
    }
  });
  advance(s);
  return s;
}

export function addCard(s: BattleState, owner: Player, name: string, zone: Zone): Card {
  const def = starterCard(name);
  const card: Card = {
    id: s.cards.length, name: def.name, deck: def.deck, owner, zone, side: owner, movedAt: 0,
    entered: false, used: false, negated: false, negatedBy: [], changes: [], undone: [], stopped: [],
  };
  s.cards.push(card);
  if (zone === 'deck') s.decks[owner].push(card.id);
  return card;
}

/** Make the legal move at `index` in `state.decision.options`. The state passed in is not changed. */
export function play(state: BattleState, index: number, driver: Driver = BATTLE): BattleState {
  const move = state.decision?.options[index];
  if (!move) throw new Error(`No legal move ${index}`);
  const s = structuredClone(state);
  s.decision = undefined;
  push(s, ...structuredClone(move.then));
  advance(s, driver);
  return s;
}

/** `play`, but on the state itself. For the AI, which plays out thousands of moves on copies it throws away. */
export function playInPlace(s: BattleState, index: number, driver: Driver = BATTLE) {
  const { then } = s.decision!.options[index];
  s.decision = undefined;
  push(s, ...then);
  advance(s, driver);
}

// ─── Reading the state ──────────────────────────────────────────────

export const isNegated = (s: BattleState, id: number): boolean => s.cards[id].negated;

/** Some card that negated it is not negated itself. */
const stillNegated = (s: BattleState, c: Card) => c.negatedBy.some((n) => !s.cards[n].negated);

export function charactersOf(s: BattleState, side: Player): Card[] {
  return s.cards.filter((c) => c.zone === 'battle' && c.side === side && isCharacter(c));
}

/** The alignment a card has now. A GE/EE card is good for the attacker and evil for the defender. */
function alignOf(s: BattleState, c: Card): Align {
  const def = defOf(c);
  if (kindOf(c) === 'artifact') return 'neutral';
  if (def.align !== 'neutral' || !def.goodUse) return def.align;
  return c.zone === 'battle' ? (c.side === s.active ? 'good' : 'evil') : 'neutral';
}

/** A Covenant or Curse lying in a territory is there as an Artifact. */
export function kindOf(c: Card): Kind {
  const def = defOf(c);
  return def.artifactUse && c.zone === 'territory' ? 'artifact' : def.kind;
}

function matches(s: BattleState, c: Card, f: Filter): boolean {
  const def = defOf(c);
  // Outside battle a GE/EE card counts as either alignment.
  const align = alignOf(s, c);
  const eitherWay = align === 'neutral' && def.goodUse && def.evilUse;
  return (
    (!f.align || align === f.align || eitherWay) &&
    (!f.kind || kindOf(c) === f.kind) &&
    (!f.book || def.book === f.book) &&
    (!f.oldTestament || def.oldTestament) &&
    (!f.brigade || def.brigades.includes(f.brigade)) &&
    (!f.identifier || def.identifiers.includes(f.identifier)) &&
    (!f.generic || def.generic) &&
    (!f.warrior || def.warrior) &&
    (!f.weapon || def.weapon) &&
    (!f.female || def.female) &&
    (!f.minStrength || def.good[0] >= f.minStrength)
  );
}

/** Pharaoh and Goliath: on while their ability is not negated and one Hero is attacking alone. */
export function isProtectedFromHeroes(s: BattleState, c: Card): boolean {
  return (
    c.zone === 'battle' && !!abilityOf(defOf(c).text)?.protectFromLoneHeroes &&
    !isNegated(s, c.id) && charactersOf(s, s.active).length === 1
  );
}

/** An ability on a card of the opposite alignment, or on a neutral one the opponent controls (REG, Harm). */
function harms(s: BattleState, source: Card, target: Card): boolean {
  const align = alignOf(s, source);
  return align === 'neutral' ? source.side !== target.side : align !== alignOf(s, target);
}

/** Heroes and the Enhancements they use cannot touch a card protected from them. Dominants can. */
function canTouch(s: BattleState, source: Card, target: Card): boolean {
  if (abilityOf(defOf(target).text)?.protectWithEvilWeapon && !isNegated(s, target.id) && harms(s, source, target)
    && s.cards.some((c) => c.zone === 'battle' && matches(s, c, { align: 'evil', weapon: true }))) return false;
  const fromHeroes = source.side === s.active && ['hero', 'enhancement'].includes(defOf(source).kind);
  return !(fromHeroes && isProtectedFromHeroes(s, target));
}

export interface Numbers {
  strength: number;
  toughness: number;
}

/** Everything on one side of the battle added up. Negated cards still count. */
export function numbersOf(s: BattleState, side: Player): Numbers {
  const total = { strength: 0, toughness: 0 };
  for (const c of s.cards) {
    if (c.zone !== 'battle' || c.side !== side) continue;
    const [strength, toughness] = side === s.active ? defOf(c).good : defOf(c).evil;
    total.strength += strength;
    total.toughness += toughness;
  }
  return total;
}

/** Who would be defeated if the battle ended now. */
export function standing(s: BattleState): { attackerBeaten: boolean; defenderBeaten: boolean; protectedOnly: boolean } {
  const a = numbersOf(s, s.active);
  const d = numbersOf(s, other(s.active));
  const shielded = charactersOf(s, other(s.active)).some((c) => isProtectedFromHeroes(s, c));
  const wins = a.strength >= d.toughness;
  return {
    attackerBeaten: d.strength >= a.toughness,
    defenderBeaten: wins && !shielded,
    // Partial protection: the protected character holds, the others with it do not.
    protectedOnly: wins && shielded,
  };
}

function initiative(s: BattleState): { player: Player; losing: boolean } {
  const { attackerBeaten, defenderBeaten } = standing(s);
  if (attackerBeaten !== defenderBeaten) return { player: attackerBeaten ? s.active : other(s.active), losing: true };
  return { player: other(s.lastPlay), losing: false };
}

export const sharesBrigade = (a: Card, b: Card) => defOf(a).brigades.some((x) => defOf(b).brigades.includes(x));

function canUse(s: BattleState, player: Player, c: Card): boolean {
  const def = defOf(c);
  return (
    def.kind === 'enhancement' && (player === s.active ? def.goodUse : def.evilUse) &&
    charactersOf(s, player).some((ch) => sharesBrigade(ch, c))
  );
}

export const handOf = (s: BattleState, player: Player) => s.cards.filter((c) => c.zone === 'hand' && c.owner === player);

// ─── Moving cards ───────────────────────────────────────────────────

/** LIFO: the first task given is the first to run. */
export function push(s: BattleState, ...tasks: Task[]) {
  s.tasks.push(...tasks.reverse());
}

export function nextRandom(s: BattleState): number {
  s.random = (s.random + 0x6d2b79f5) | 0;
  let t = Math.imul(s.random ^ (s.random >>> 15), 1 | s.random);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function shuffle(s: BattleState, player: Player) {
  const deck = s.decks[player];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom(s) * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
}

export function moveCard(s: BattleState, id: number, to: Place, band = false): Change {
  const c = s.cards[id];
  const from: Place = { zone: c.zone, side: c.side, searched: to.zone !== 'deck' && to.searched };
  if (c.zone === 'deck') {
    const deck = s.decks[c.owner];
    from.index = deck.indexOf(id);
    deck.splice(from.index, 1);
    if (from.searched) shuffle(s, c.owner);
  }
  noteSeen(s, c, to);
  c.zone = to.zone;
  c.side = to.zone === 'battle' || to.zone === 'redeemed' ? to.side : c.owner;
  c.movedAt = ++s.clock;
  if (to.zone === 'deck') {
    const deck = s.decks[c.owner];
    deck.splice(Math.min(to.index ?? 0, deck.length), 0, id);
    if (to.searched) shuffle(s, c.owner);
  }
  return { kind: 'move', card: id, from, to, at: c.movedAt, band };
}

/** What the other player still knows about this player's hand once `c` goes `to` somewhere. */
function noteSeen(s: BattleState, c: Card, to: Place) {
  // Nobody sees which card goes face down, so any card it could be is a secret again.
  if (c.zone === 'hand' && to.zone === 'pile') for (const x of handOf(s, c.owner)) if (defOf(x).artifactUse) x.shown = undefined;
  // A drawn card is secret. One found in the deck, or that was in the open, is not.
  c.shown = to.zone === 'hand' && (c.zone !== 'deck' || !!to.searched) ? true : undefined;
}

type MoveChange = Extract<Change, { kind: 'move' }>;

const stillThere = (s: BattleState, ch: MoveChange) => s.cards[ch.card].movedAt === ch.at;

/** Where reversing a move sends the card. A banded character always goes to territory. */
function backTo(ch: MoveChange): Place {
  return ch.band && ch.to.zone === 'battle' ? { zone: 'territory', side: ch.from.side } : ch.from;
}

function reverse(s: BattleState, ch: MoveChange): Change {
  const back = moveCard(s, ch.card, backTo(ch), ch.band) as MoveChange;
  // Reversing the reversal must put the card where the ability had put it.
  back.from = ch.to;
  if (ch.band) s.cards[ch.card].entered = ch.to.zone !== 'battle';
  return back;
}

function leavesBattle(s: BattleState, ch: MoveChange): boolean {
  return s.cards[ch.card].zone === 'battle' && isCharacter(s.cards[ch.card]) && backTo(ch).zone !== 'battle';
}

/** Move a card for an ability, remember it so a negate can reverse it, and take its weapon along. */
function moveFor(s: BattleState, source: Card, id: number, to: Place, band = false) {
  source.changes.push(moveCard(s, id, to, band));
  const carries = s.cards.find((w) => w.equippedTo === id && inPlay(w));
  if (carries) source.changes.push(moveCard(s, carries.id, to));
}

// ─── Negating ───────────────────────────────────────────────────────

function negate(s: BattleState, source: Card, target: Card) {
  say(s, `${source.name} negates ${target.name}.`);
  source.changes.push({ kind: 'negate', card: target.id });
  target.negatedBy.push(source.id);
  if (!target.negated) turnOff(s, target, source, [source.id]);
}

/**
 * A card that left play is a new card when it is played again (REG, returning to
 * face value): an old negate does not reach it. What it did the first time stays
 * done, and can still be reversed, so that is kept under an id of its own.
 */
function playAfresh(s: BattleState, c: Card) {
  if (inPlay(c) || !(c.negatedBy.length || c.changes.length || c.undone.length || c.stopped.length)) return;
  const past = s.cards.length;
  const rename = (id: number) => (id === c.id ? past : id);
  const renameNegates = (ch: Change): Change => (ch.kind === 'negate' ? { ...ch, card: rename(ch.card) } : ch);
  s.cards.push({
    ...c, id: past, zone: 'past', equippedTo: undefined,
    stopped: c.stopped.map((t) => ('card' in t ? { ...t, card: rename(t.card) } : t)),
  });
  Object.assign(c, { negated: false, negatedBy: [], changes: [], undone: [], stopped: [] });
  for (const x of s.cards) {
    x.negatedBy = x.negatedBy.map(rename);
    x.changes = x.changes.map(renameNegates);
    x.undone = x.undone.map(renameNegates);
  }
}

/**
 * `card` has just become negated because of `cause`: take back what it did.
 * `chain` holds the cards this has already passed through. Cards can negate each
 * other in a circle (a weapon negates the card that kept its own negate away);
 * then the newest negate stands.
 */
function turnOff(s: BattleState, card: Card, cause: Card, chain: number[]) {
  card.negated = true;
  s.tasks = s.tasks.filter((task) => {
    if (!('card' in task) || task.card !== card.id || task.t === 'activate') return true;
    if (task.t === 'leave') {
      // Those characters have not left yet, so the changes are still as they were.
      const owner = s.cards[task.owner];
      (task.restoring ? owner.undone : owner.changes).push(...task.changes);
    } else {
      card.stopped.push('asked' in task ? { ...task, asked: undefined } : task);
    }
    return false;
  });
  const leaving: Change[] = [];
  const back: MoveChange[] = [];
  const freed: Task[] = [];
  for (const ch of card.changes.splice(0).reverse()) {
    if (ch.kind === 'negate') {
      card.undone.push(ch);
      const target = s.cards[ch.card];
      if (target.negated && !chain.includes(target.id) && !stillNegated(s, target)) {
        freed.push({ t: 'reactivate', card: target.id, chain: [...chain, card.id], inPlay: inPlay(target) });
      }
    } else if (stillThere(s, ch)) {
      if (leavesBattle(s, ch)) leaving.unshift(ch);
      else {
        card.undone.push(reverse(s, ch));
        back.push(ch);
      }
    }
  }
  sayReversals(s, card, back);
  push(s, ...freed);
  if (leaving.length) push(s, { t: 'leave', card: cause.id, owner: card.id, changes: leaving, restoring: false });
}

/** `card` is no longer negated: what it did comes back, and what was stopped happens after all. */
function turnOn(s: BattleState, card: Card, chain: number[]) {
  card.negated = false;
  // `chain` ends with the card that had negated it.
  say(s, `  ${card.name} works again, because ${s.cards[chain.at(-1)!].name} is negated.`);
  const leaving: Change[] = [];
  const back: MoveChange[] = [];
  for (const ch of card.undone.splice(0).reverse()) {
    if (ch.kind === 'negate') {
      card.changes.push(ch);
      const target = s.cards[ch.card];
      if (!target.negated && !chain.includes(target.id)) turnOff(s, target, card, [...chain, card.id]);
    } else if (stillThere(s, ch)) {
      if (leavesBattle(s, ch)) leaving.push(ch);
      else {
        card.changes.push(reverse(s, ch));
        back.push(ch);
      }
    }
  }
  sayReversals(s, card, back, true);
  if (leaving.length) push(s, { t: 'leave', card: card.id, owner: card.id, changes: leaving, restoring: true });
  s.tasks.push(...card.stopped.splice(0));
}

// ─── Running ────────────────────────────────────────────────────────

export function say(s: BattleState, line: string) {
  s.log.push(line);
}

const PLACE_WORDS: Record<Zone, string> = {
  hand: 'hand', territory: 'territory', battle: 'battle', deck: 'deck', reserve: 'Reserve',
  discard: 'the discard pile', bondage: 'the Land of Bondage', redeemed: 'the Land of Redemption', pile: 'the Artifact pile', played: '', past: '',
};

function describeMove(s: BattleState, id: number): string {
  const c = s.cards[id];
  return `${c.name} goes back to ${PLACE_WORDS[c.zone]}.`;
}

/** What goes back because `card` was negated, or is so no longer. Cards that were only drawn are not named: nobody showed them. */
function sayReversals(s: BattleState, card: Card, changes: MoveChange[], again = false) {
  const wasDrawn = (ch: MoveChange) => [ch.from, ch.to].every((p) => (p.zone === 'deck' || p.zone === 'hand') && !p.searched);
  const secret = changes.filter(wasDrawn);
  for (const zone of ['deck', 'hand'] as const) {
    const count = secret.filter((ch) => s.cards[ch.card].zone === zone).length;
    if (count === 0) continue;
    // A draw that is undone ends in the deck, and one that happens after all in hand. The others were put in the deck.
    const how = (zone === 'hand') === again ? `drawn with ${card.name}` : `${card.name} put in the deck`;
    say(s, `  ${count === 1 ? 'The card' : `The ${count} cards`} ${how} ${count === 1 ? 'goes' : 'go'} back to ${zone}.`);
  }
  for (const ch of changes) if (!wasDrawn(ch)) say(s, `  ${describeMove(s, ch.card)}`);
}

export function ask(s: BattleState, player: Player, kind: Decision['kind'], prompt: string, options: Move[], source?: number) {
  s.decision = { player, kind, prompt, options, source };
}

/** Tasks that are not part of an ability. */
const BETWEEN_ABILITIES: readonly Task['t'][] = ['enter', 'loneAttack', 'playEnhancement', 'playDominant', 'pass', 'noDominant', 'noBlock', 'settle', 'surrender', 'game'];

/** Abilities that something set off wait until no other ability is under way, the active player's first (REG, Triggered Effect and Action Priority). */
function trigger(s: BattleState, ...triggered: Extract<Task, { t: 'triggered' }>[]) {
  const after = (task: Extract<Task, { t: 'triggered' }>, t: Task) =>
    t.t !== 'triggered' || s.cards[t.card].owner === s.active || s.cards[task.card].owner !== s.active;
  for (const task of triggered) {
    let at = s.tasks.length;
    while (at > 0 && !BETWEEN_ABILITIES.includes(s.tasks[at - 1].t) && after(task, s.tasks[at - 1])) at--;
    s.tasks.splice(at, 0, task);
  }
}

export const move = (label: string, cards: number[], ...then: Task[]): Move => ({ label, cards, then });

/** What happens when no ability is waiting. A battle alone and a whole game differ only here. */
export interface Driver {
  /** Take the next step. False when there is nothing left to do. */
  next(s: BattleState): boolean;
  run?(s: BattleState, step: GameStep): void;
  /** Checked after every step, so a win stops everything else. */
  over?(s: BattleState): boolean;
}

export function advance(s: BattleState, driver: Driver = BATTLE) {
  while (!s.decision && !driver.over?.(s)) {
    s.onStep?.();
    const task = s.tasks.pop();
    if (task?.t === 'game') driver.run!(s, task.step);
    else if (task) run(s, task);
    else if (!driver.next(s)) return;
  }
}

const BATTLE: Driver = { next: battleStep };

export function battleStep(s: BattleState): boolean {
  if (s.phase === 'done') return false;
  discardUnusable(s);
  nextStep(s);
  return true;
}

/** An Enhancement stays in battle only while a character there could use it. */
function discardUnusable(s: BattleState) {
  for (const c of s.cards) {
    if (c.zone !== 'battle' || defOf(c).kind !== 'enhancement' || c.equippedTo !== undefined) continue;
    if (canUse(s, c.side, c)) continue;
    moveCard(s, c.id, { zone: 'discard', side: c.owner });
    say(s, `${c.name} is discarded: no character in battle can use it.`);
  }
}

export function attackMoves(s: BattleState): Move[] {
  return s.cards
    .filter((c) => c.owner === s.active && defOf(c).kind === 'hero' && (c.zone === 'hand' || c.zone === 'territory'))
    .map((h) => move(`Attack with ${h.name} from ${h.zone}`, [h.id], { t: 'enter', card: h.id, side: s.active }, { t: 'loneAttack' }));
}

function nextStep(s: BattleState) {
  const me = s.active;
  const them = other(me);
  if (s.phase === 'attack') {
    const attacks = attackMoves(s);
    if (attacks.length === 0) throw new Error('The attacker has no Hero to attack with');
    s.phase = 'block';
    return ask(s, me, 'attack', 'Attack with a Hero.', attacks);
  }
  const offered = s.dominantOffers.shift();
  if (offered !== undefined) return offerDominant(s, offered);

  const attackers = charactersOf(s, me);
  const defenders = charactersOf(s, them);
  if (s.phase === 'block') {
    if (attackers.length === 0) {
      s.phase = 'ending';
      return;
    }
    if (defenders.length) {
      s.phase = 'fight';
      return;
    }
    const blockers = s.cards.filter((c) => c.owner === them && defOf(c).kind === 'evilCharacter' && !c.entered && (c.zone === 'hand' || c.zone === 'territory'));
    return ask(s, them, 'block', 'Block with an Evil Character.', [
      ...blockers.map((b) => move(`Block with ${b.name} from ${b.zone}`, [b.id], { t: 'enter', card: b.id, side: them })),
      move('Do not block', [], { t: 'noBlock' }),
    ]);
  }
  if (s.phase === 'fight' && attackers.length && defenders.length) {
    const { player, losing } = initiative(s);
    const plays = handOf(s, player).filter((c) => canUse(s, player, c));
    return ask(s, player, 'initiative', losing ? 'You are losing: play an Enhancement or let the battle end.' : 'You have initiative: play an Enhancement or pass.', [
      ...plays.map((c) => move(`Play ${c.name}`, [c.id], { t: 'playEnhancement', card: c.id })),
      move('Pass', [], { t: 'pass' }),
    ]);
  }
  if (s.phase === 'fight') {
    // One side is empty. Only a Dominant can carry the battle on; both were just offered one.
    s.phase = 'ending';
  }
  if (attackers.length && defenders.length && s.passes === 0) {
    s.phase = 'fight';
    return;
  }
  resolve(s);
}

/** The Dominants a player could play now. They need no initiative, or even a battle. */
function dominantMoves(s: BattleState, player: Player): Move[] {
  return handOf(s, player).filter((c) => {
    if (defOf(c).kind !== 'dominant') return false;
    const [first] = abilityOf(defOf(c).text)!.effects!;
    if (first.do === 'rescue') return s.cards.some((l) => l.zone === 'bondage' && l.owner !== player);
    // "O.T. human may band" needs that Hero in battle. The evil ones can always search, or discard a Hero.
    if (defOf(c).align === 'good') return player === s.active && charactersOf(s, player).some((h) => defOf(h).oldTestament);
    return true;
  }).map((c) => move(`Play ${c.name}`, [c.id], { t: 'playDominant', card: c.id }));
}

export function offerDominant(s: BattleState, player: Player) {
  const plays = dominantMoves(s, player);
  if (plays.length === 0) return;
  ask(s, player, 'dominant', 'You may play a Dominant.', [...plays, move('No Dominant now', [], { t: 'noDominant' })]);
}

function run(s: BattleState, task: Task) {
  switch (task.t) {
    case 'log': return say(s, task.line);
    case 'noDominant': return;
    case 'noBlock':
      say(s, `${who(s, other(s.active))} does not block.`);
      s.phase = 'ending';
      s.dominantOffers = [s.active, other(s.active)];
      return;
    case 'pass': {
      const { player, losing } = initiative(s);
      say(s, `${who(s, player)} ${losing ? 'plays nothing' : 'passes'}.`);
      s.passes++;
      // Three passes in a row end a stalemate or mutual destruction.
      if (losing || s.passes === 3) s.phase = 'ending';
      // Also after the third: a Dominant can still carry the battle on.
      if (!losing) s.lastPlay = player;
      s.dominantOffers = [s.active, other(s.active)];
      return;
    }
    case 'enter': {
      const c = s.cards[task.card];
      if (task.added) {
        say(s, `${c.name} is added to battle from ${c.zone}.`);
        broughtIn(s, task.side);
      }
      else {
        say(s, `${who(s, task.side)} ${task.side === s.active ? 'attacks' : 'blocks'} with ${c.name} from ${c.zone}.`);
        played(s, task.side);
      }
      putInBattle(s, task.card, task.side);
      return activateGroup(s, [task.card]);
    }
    case 'loneAttack': return loneAttack(s);
    case 'playEnhancement': {
      const c = s.cards[task.card];
      playAfresh(s, c);
      say(s, `${who(s, c.owner)} plays ${c.name}.`);
      played(s, c.owner);
      c.equippedTo = undefined;
      moveCard(s, c.id, { zone: 'battle', side: c.owner });
      return push(s, { t: 'effects', card: c.id, effects: effectsFor(c, task.target), target: task.target });
    }
    case 'playDominant': {
      const c = s.cards[task.card];
      say(s, `${who(s, c.owner)} plays ${c.name}.`);
      s.passes = 0;
      // Whoever played a Dominant is first in line for the next one.
      s.dominantOffers = [c.owner, other(c.owner)];
      return playOnce(s, c);
    }
    case 'putAway': return putAway(s, s.cards[task.card]);
    case 'order': return chooseOrder(s, task.cards);
    case 'activate':
      return activate(s, s.cards[task.card]);
    case 'effects': return runEffects(s, task);
    case 'triggered': {
      if (!task.effects) return activate(s, s.cards[task.card]);
      return isNegated(s, task.card) ? undefined : push(s, { t: 'effects', card: task.card, effects: task.effects });
    }
    case 'negate': {
      const source = s.cards[task.card];
      if (task.discard) push(s, { t: 'remove', card: source.id, targets: [task.target], to: 'discard' });
      return negate(s, source, s.cards[task.target]);
    }
    case 'reactivate': {
      const c = s.cards[task.card];
      // It may have been negated again meanwhile, or have left play, which ends it for good.
      if (!c.negated || stillNegated(s, c) || (task.inPlay && !inPlay(c))) return;
      s.onStep?.('restart');
      return turnOn(s, c, task.chain);
    }
    case 'remove': return remove(s, task);
    case 'leave': return leave(s, task);
    case 'move': {
      const source = s.cards[task.card];
      // "Underdeck a card from hand to draw 1" does not say which card went.
      if (defOf(source).kind === 'lostSoul') for (const c of handOf(s, source.side)) c.shown = undefined;
      moveFor(s, source, task.target, task.to);
      if (task.to.zone === 'bondage') trigger(s, { t: 'triggered', card: task.target });
      return;
    }
    case 'bandPick': return bandPick(s, task);
    case 'bandIn': {
      const source = s.cards[task.card];
      say(s, `${source.name} brings in ${task.picked.map((id) => s.cards[id].name).join(', ')}.`);
      for (const id of task.picked) {
        playAfresh(s, s.cards[id]);
        moveFor(s, source, id, { zone: 'battle', side: source.side }, true);
        s.cards[id].entered = true;
      }
      broughtIn(s, source.side);
      return activateGroup(s, task.picked);
    }
    case 'exchange': {
      const [source, out, into] = [s.cards[task.card], s.cards[task.out], s.cards[task.in]];
      say(s, source === out ? `${out.name} is exchanged with ${into.name}.` : `${source.name} exchanges ${out.name} for ${into.name}.`);
      const [there, here]: [Place, Place] = [{ zone: into.zone, side: into.side }, { zone: out.zone, side: out.side }];
      source.changes.push(moveCard(s, out.id, there), moveCard(s, into.id, { ...here, searched: true }));
      if (here.zone !== 'battle') return;
      into.entered = true;
      broughtIn(s, here.side!);
      return activateGroup(s, [into.id]);
    }
    case 'peek': return peek(s, task);
    case 'top': return takeTop(s, task);
    case 'archerAnswer': return archerAnswer(s, task);
    case 'draw': return draw(s, s.cards[task.card], task.count);
    case 'look':
      for (const c of handOf(s, other(s.cards[task.card].side))) c.shown = true;
      return;
    case 'keepWeapon':
      s.cards[task.weapon].equippedTo = task.holder;
      return say(s, `${s.cards[task.holder].name} keeps ${s.cards[task.weapon].name}.`);
    case 'settle': return settle(s, task.rescued);
    case 'surrender': {
      const soul = s.cards[task.card];
      say(s, `${soul.name} is rescued.`);
      // "You" is the player who lost the soul, so the draw comes before it changes hands.
      if (abilityOf(defOf(soul).text)?.drawIfRescued && !isNegated(s, soul.id)) draw(s, soul, 1);
      moveCard(s, soul.id, { zone: 'redeemed', side: s.active });
      s.phase = 'done';
      return;
    }
  }
}

const who = (s: BattleState, p: Player) => s.names[p];
/** The same in the middle of a sentence. */
const whom = (s: BattleState, p: Player) => s.names[p].replace(/^The/, 'the');

function played(s: BattleState, player: Player) {
  s.lastPlay = player;
  s.passes = 0;
  s.dominantOffers = [s.active, other(s.active)];
}

/**
 * An ability put a character in battle. That is a card played in battle by the
 * player who used it (REG, Play), so in a stalemate the other player has initiative.
 */
function broughtIn(s: BattleState, player: Player) {
  s.lastPlay = player;
  s.passes = 0;
}

function putInBattle(s: BattleState, id: number, side: Player) {
  playAfresh(s, s.cards[id]);
  moveCard(s, id, { zone: 'battle', side });
  s.cards[id].entered = true;
  const weapon = s.cards.find((w) => w.equippedTo === id && inPlay(w));
  if (weapon) moveCard(s, weapon.id, { zone: 'battle', side });
}

/** "May band to X, or draw 1" too: the whole ability waits its turn. */
const bringsIn = (c: Card) => !!abilityOf(defOf(c).text)?.effects?.some((e) => (e.do === 'choose' ? e.options : [e]).some((o) => o.do === 'band' || o.do === 'exchangeSelf'));

/**
 * Characters that enter together act together: first every ability that cannot
 * bring in a character, then every weapon, then the bands and exchanges
 * (REG, Ability Activation Order).
 */
function activateGroup(s: BattleState, ids: number[]) {
  // The ability that brought them in may have ended with that.
  for (const c of s.cards) if (c.zone === 'played' && !s.tasks.some((t) => t.t === 'effects' && t.card === c.id)) putAway(s, c);
  const last = ids.filter((id) => bringsIn(s.cards[id]));
  const weapons = s.cards.filter((w) => w.equippedTo !== undefined && ids.includes(w.equippedTo) && w.zone === 'battle').map((w) => w.id);
  push(s, ...[ids.filter((id) => !last.includes(id)), weapons, last].map((cards): Task => ({ t: 'order', cards })));
}

/** Within each of those steps the order is up to the player whose cards they are. */
function chooseOrder(s: BattleState, ids: number[]) {
  const acting = ids.filter((id) => acts(s, s.cards[id]));
  if (acting.length < 2) return push(s, ...ids.map((id): Task => ({ t: 'activate', card: id })));
  ask(s, s.cards[ids[0]].side, 'choice', 'Your cards act one at a time.', acting.map((id) =>
    move(`Use ${s.cards[id].name} first`, [id], { t: 'activate', card: id }, { t: 'order', cards: ids.filter((x) => x !== id) })));
}

/** Whether anything will happen when this card's turn comes. */
function acts(s: BattleState, c: Card) {
  return c.zone === 'battle' && !isNegated(s, c.id) && !(c.used && isCharacter(c) && !defOf(c).generic) && !!abilityOf(defOf(c).text)?.effects;
}

/** Play a card that does not stay: it is discarded when its ability ends, not before (REG, Dominant). */
export function playOnce(s: BattleState, c: Card) {
  moveCard(s, c.id, { zone: 'played', side: c.owner });
  push(s, { t: 'effects', card: c.id, effects: abilityOf(defOf(c).text)!.effects! }, { t: 'putAway', card: c.id });
}

function putAway(s: BattleState, c: Card) {
  if (c.zone === 'played') moveCard(s, c.id, { zone: 'discard', side: c.owner });
}

function activate(s: BattleState, c: Card) {
  if ((isCharacter(c) || c.equippedTo !== undefined) && c.zone !== 'battle') return;
  // Back after its band was negated: unless it is generic, it does not get a second use.
  if (c.used && isCharacter(c) && !defOf(c).generic) return;
  const ability = abilityOf(defOf(c).text);
  if (!ability) return;
  if (isNegated(s, c.id)) return say(s, `${c.name} is negated, so its ability does not happen.`);
  c.used = true;
  if (ability.effects) push(s, { t: 'effects', card: c.id, effects: ability.effects });
}

function loneAttack(s: BattleState) {
  const heroes = charactersOf(s, s.active);
  if (heroes.length !== 1) return;
  const fort = s.cards.find((c) => c.owner === s.active && c.zone === 'territory' && abilityOf(defOf(c).text)?.loneAttackDraw === defOf(heroes[0]).book);
  if (fort && !isNegated(s, fort.id)) push(s, { t: 'effects', card: fort.id, effects: [{ do: 'choose', may: true, options: [{ do: 'draw', count: 1 }] }] });
}

// ─── Effects ────────────────────────────────────────────────────────

/** Played in special initiative, "negate X or bounce Y" can only be the negate. */
function effectsFor(c: Card, target?: number): Effect[] {
  const effects = abilityOf(defOf(c).text)?.effects ?? [];
  const [first, ...rest] = effects;
  if (target === undefined || first?.do !== 'choose') return effects;
  return [first.options.find((e) => e.do === 'negate')!, ...rest];
}

export function negateTargets(s: BattleState, source: Card, what: Filter): Card[] {
  // Dominants cannot be negated, and a negate cannot negate itself.
  return s.cards.filter((c) => c.id !== source.id && (inPlay(c) || c.zone === 'bondage') && defOf(c).kind !== 'dominant' && matches(s, c, what));
}

export function removeTargets(s: BattleState, source: Card, what: Filter, where: 'play' | 'territory'): Card[] {
  return s.cards.filter((c) => (where === 'play' ? inPlay(c) : c.zone === 'territory') && c.id !== source.id && matches(s, c, what) && canTouch(s, source, c));
}

/** Nobody may take a card out of any Reserve in the first round. */
export const reserveClosed = (s: BattleState) => !!s.game && s.game.turn <= 2;

function runEffects(s: BattleState, task: Extract<Task, { t: 'effects' }>) {
  const [effect, ...rest] = task.effects;
  if (!effect) return;
  const source = s.cards[task.card];
  if (rest.length) push(s, { t: 'effects', card: source.id, effects: rest });
  if (task.target !== undefined && effect.do === 'negate') {
    return push(s, { t: 'negate', card: source.id, target: task.target, discard: effect.discard });
  }
  if (effect.do === 'choose') {
    const options = effect.options.flatMap((e) => choices(s, source, e));
    if (options.length === 0) return;
    // A card played only for this did nothing: say so.
    const nothing: Task[] = source.zone === 'played' ? [{ t: 'log', line: `${who(s, source.side)} takes nothing with ${source.name}.` }] : [];
    if (effect.may) options.push(move('Do nothing', [], ...nothing));
    else if (options.length === 1) return push(s, ...options[0].then);
    return ask(s, source.side, 'choice', `${source.name}: ${defOf(source).text}`, options, source.id);
  }
  const options = choices(s, source, effect);
  if (options.length === 0) return;
  if (options.length === 1) return push(s, ...options[0].then);
  const chooser = effect.do === 'opponentHand' ? other(source.side) : source.side;
  ask(s, chooser, 'choice', `${source.name}: ${defOf(source).text}`, options, source.id);
}

/** Every way to carry out one effect. Empty when it cannot be done. */
function choices(s: BattleState, source: Card, e: Effect): Move[] {
  const me = source.side;
  const id = source.id;
  const mine = (c: Card) => c.owner === me;
  const inPile = (from: Pile[], what: Filter) => s.cards.filter((c) => mine(c) && (from as string[]).includes(c.zone) && !(c.zone === 'reserve' && reserveClosed(s)) && defOf(c).kind !== 'lostSoul' && matches(s, c, what));
  const deckEnd = (to: 'topdeck' | 'underdeck', owner: Player): Place => ({ zone: 'deck', side: owner, index: to === 'topdeck' ? 0 : BOTTOM });

  switch (e.do) {
    case 'choose':
      return e.options.flatMap((o) => choices(s, source, o));
    case 'negate':
      return negateTargets(s, source, e.what).map((c) =>
        move(`Negate ${e.discard ? 'and discard ' : ''}${c.name}${whereNote(c)}`, [c.id], { t: 'negate', card: id, target: c.id, discard: e.discard }));
    case 'remove':
      return removeTargets(s, source, e.what, e.where).filter((c) => e.to !== 'hand' || handRoom(s, c.owner)).map((c) =>
        move(`${REMOVE_WORDS[e.to]} ${c.name}${whereNote(c)}`, [c.id], { t: 'remove', card: id, targets: [c.id], to: e.to }));
    case 'removeAll':
      return [move('All', [], { t: 'remove', card: id, targets: e.what, to: e.to })];
    case 'discardSelfToDiscard':
      return removeTargets(s, source, e.what, 'play').map((c) =>
        move(`Discard ${source.name} to discard ${c.name}${whereNote(c)}`, [c.id], { t: 'remove', card: id, targets: [c.id, id], to: 'discard' }));
    case 'discardTopToWithdraw': {
      const heroes = removeTargets(s, source, e.what, 'play').filter((c) => c.zone === 'battle');
      return ([other(me), me] as Player[]).filter((p) => s.decks[p].length).flatMap((p) => heroes.map((h) => {
        const top = s.cards[s.decks[p][0]];
        const to: Zone = defOf(top).kind === 'lostSoul' ? 'bondage' : 'discard';
        // The top card is not named: nobody has seen it yet.
        return move(`Discard the top card of ${p === me ? 'your' : 'the opponent’s'} deck to withdraw ${h.name}`, [h.id],
          { t: 'move', card: id, target: top.id, to: { zone: to, side: p } }, { t: 'remove', card: id, targets: [h.id], to: 'territory' });
      }));
    }
    case 'withdrawAllButOne': {
      const there = removeTargets(s, source, e.what, 'play').filter((c) => c.zone === 'battle');
      return there.length < 2 ? [] : there.map((stays) =>
        move(`Leave only ${stays.name} in battle`, [stays.id], { t: 'remove', card: id, targets: there.filter((c) => c !== stays).map((c) => c.id), to: 'territory' }));
    }
    case 'negateBands': {
      const bands = negateTargets(s, source, {}).filter((c) => c.zone === 'battle' && !isNegated(s, c.id)
        && abilityOf(defOf(c).text)?.effects?.some((x) => (x.do === 'choose' ? x.options : [x]).some((o) => o.do === 'band')));
      return bands.length ? [move('All', [], ...bands.map((c): Task => ({ t: 'negate', card: id, target: c.id })))] : [];
    }
    case 'chooseBlocker':
      return s.cards.filter((c) => c.zone === 'territory' && c.owner !== me && defOf(c).kind === 'evilCharacter' && mayEnter(c)).map((c) =>
        move(`Choose ${c.name} to block`, [c.id], { t: 'enter', card: c.id, side: other(me) }));
    case 'withdrawSelf':
      return source.zone === 'battle' ? [move(`Withdraw ${source.name}`, [id], { t: 'remove', card: id, targets: [id], to: 'territory' })] : [];
    case 'draw':
      return [move(`Draw ${e.count}`, [], { t: 'draw', card: id, count: e.count })];
    case 'fetch':
      if (e.to === 'hand' && !handRoom(s, me)) return [];
      return inPile(e.from, e.what).map((c) => {
        const searched = c.zone === 'deck';
        const to: Place = e.to === 'hand' ? { zone: 'hand', side: me, searched } : deckEnd(e.to, me);
        const verb = e.to === 'hand' ? 'Take' : e.to === 'topdeck' ? 'Topdeck' : 'Underdeck';
        return move(`${verb} ${c.name} from ${PLACE_WORDS[c.zone]}`, [c.id], { t: 'log', line: `${source.name} ${verb.toLowerCase()}s ${c.name} from ${PLACE_WORDS[c.zone]}.` }, { t: 'move', card: id, target: c.id, to });
      });
    case 'takeFromTop': {
      // What is there is not shown until the player has chosen to look.
      return s.decks[me].length ? [move(`Look at the top ${e.look} cards`, [], { t: 'peek', card: id, look: e.look, what: e.what })] : [];
    }
    case 'opponentHand':
      return handOf(s, other(me)).filter((c) => matches(s, c, e.what)).map((c) =>
        move(`${e.to === 'topdeck' ? 'Topdeck' : 'Underdeck'} ${c.name} from hand`, [c.id], { t: 'log', line: `${source.name} makes ${whom(s, c.owner)} ${e.to} ${c.name} from hand.` }, { t: 'move', card: id, target: c.id, to: deckEnd(e.to, c.owner) }));
    case 'band':
      return bandTargets(s, source, e.what).map((c) =>
        move(`Band to ${c.name} from ${c.zone}`, [c.id], { t: 'bandPick', card: id, what: e.what, left: e.upTo - 1, picked: [c.id] }));
    case 'exchangeSelf':
      return source.zone !== 'battle' ? [] : inPile(e.from, e.what).filter(mayEnter).map((c) =>
        move(`Exchange with ${c.name} from ${PLACE_WORDS[c.zone]}`, [c.id], { t: 'exchange', card: id, out: id, in: c.id }));
    case 'exchangeFromHand': {
      const found = inPile(['deck'], e.what);
      return handOf(s, me).flatMap((h) => found.map((c) =>
        move(`Exchange ${h.name} from hand with ${c.name} from deck`, [h.id, c.id], { t: 'exchange', card: id, out: h.id, in: c.id })));
    }
    case 'underdeckHandToDraw':
      return handOf(s, me).map((h) =>
        move(`Underdeck ${h.name} to draw 1`, [h.id], { t: 'move', card: id, target: h.id, to: deckEnd('underdeck', me) }, { t: 'draw', card: id, count: 1 }));
    case 'underdeckSelfToUnderdeck':
      return removeTargets(s, source, e.what, 'territory').map((c) =>
        move(`Underdeck ${source.name} to underdeck ${c.name}`, [c.id], { t: 'remove', card: id, targets: [c.id, id], to: 'underdeck' }));
    case 'archer':
      return removeTargets(s, source, { kind: 'hero' }, 'territory').map((c) =>
        move(`Underdeck ${c.name} in a territory`, [c.id], { t: 'archerAnswer', card: id, target: c.id }));
    case 'playSoul': {
      const from: Player[] = e.from === 'opponentDeck' ? [other(me)] : [other(me), me];
      return from.flatMap((p) => s.decks[p].map((c) => s.cards[c]).filter((c) => defOf(c).kind === 'lostSoul').map((c) =>
        move(`Play ${c.name} from ${p === me ? 'your' : 'the opponent’s'} deck`, [c.id], { t: 'log', line: `${source.name} puts ${c.name} in play from ${whom(s, p)}’s deck.` }, { t: 'move', card: id, target: c.id, to: { zone: 'bondage', side: p, searched: true } })));
    }
    case 'playEvilCharacter':
      return s.decks[other(me)].map((c) => s.cards[c]).filter((c) => defOf(c).kind === 'evilCharacter').map((c) =>
        move(`Play ${c.name} from the opponent’s deck`, [c.id], { t: 'move', card: id, target: c.id, to: { zone: 'territory', side: c.owner, searched: true } }));
    case 'discardToAdd': {
      // The cost can be paid even if there is nothing to add. Heroes in battle are not in a territory.
      return removeTargets(s, source, { kind: 'hero' }, 'territory').flatMap((h) => {
        // Only a defender has a side of the battle for an Evil Character, and only while there is a battle.
        const adds = s.phase === 'done' || me === s.active ? [] : s.cards.filter((c) => matches(s, c, e.what) && mayEnter(c) && (c.zone === 'territory' || (c.zone === 'hand' && c.owner === me)));
        const cost: Task[] = [{ t: 'remove', card: id, targets: [h.id], to: 'discard' }];
        if (adds.length === 0) return [move(`Discard ${h.name} from territory`, [h.id], ...cost)];
        return adds.map((c) => move(`Discard ${h.name} from territory to add ${c.name} from ${c.zone} to battle`, [h.id, c.id], ...cost, { t: 'enter', card: c.id, side: me, added: true }));
      });
    }
    case 'rescue':
      return s.cards.filter((c) => c.zone === 'bondage' && c.owner !== me).map((c) =>
        move(`Rescue ${c.name}`, [c.id], { t: 'negate', card: id, target: c.id }, { t: 'log', line: `${c.name} is rescued.` }, { t: 'move', card: id, target: c.id, to: { zone: 'redeemed', side: me } }));
    case 'look':
      return [move(`Look at ${e.at}`, [], { t: 'log', line: `${source.name} lets ${whom(s, me)} look at ${e.at}.` }, ...(e.at.endsWith('hand') ? [{ t: 'look' as const, card: id }] : []))];
  }
}

const REMOVE_WORDS: Record<RemoveTo, string> = {
  discard: 'Discard', underdeck: 'Underdeck', topdeck: 'Topdeck', hand: 'Bounce', shuffle: 'Shuffle', territory: 'Withdraw',
};
const whereNote = (c: Card) => (c.zone === 'territory' ? ' in territory' : '');

// ─── Banding ────────────────────────────────────────────────────────

function bandTargets(s: BattleState, source: Card, what: Filter, picked: number[] = []): Card[] {
  // A band helps a character already in battle, so there has to be one.
  if (charactersOf(s, source.side).length === 0) return [];
  if (isCharacter(source) && source.zone !== 'battle') return [];
  return s.cards.filter((c) =>
    matches(s, c, what) && !(what.opponents && c.owner === source.side) && !picked.includes(c.id) && mayEnter(c) &&
    (c.zone === 'territory' || (c.zone === 'hand' && c.owner === source.side)));
}

function bandPick(s: BattleState, task: Extract<Task, { t: 'bandPick' }>) {
  const source = s.cards[task.card];
  const more = task.left > 0 ? bandTargets(s, source, task.what, task.picked) : [];
  const done: Task = { t: 'bandIn', card: source.id, picked: task.picked };
  if (more.length === 0) return push(s, done);
  ask(s, source.side, 'choice', `${source.name}: band to another?`, [
    ...more.map((c) => move(`Band to ${c.name} from ${c.zone}`, [c.id], { ...task, left: task.left - 1, picked: [...task.picked, c.id] })),
    move('That is all', [], done),
  ], source.id);
}

// ─── Drawing and looking ────────────────────────────────────────────

const HAND_LIMIT = 16;
const handRoom = (s: BattleState, player: Player) => HAND_LIMIT - handOf(s, player).length;

/**
 * Draw, putting each Lost Soul in play and replacing it. Returns the moves, and
 * the Lost Souls whose abilities now happen.
 */
export function drawCards(s: BattleState, player: Player, count: number) {
  const drawn: Change[] = [];
  const souls: Extract<Task, { t: 'triggered' }>[] = [];
  const most = Math.min(count, handRoom(s, player));
  while (drawn.length < most && s.decks[player].length) {
    const c = s.cards[s.decks[player][0]];
    if (defOf(c).kind === 'lostSoul') {
      // By game rule, so negating the draw does not take it back.
      moveCard(s, c.id, { zone: 'bondage', side: player });
      say(s, `${who(s, player)} draws ${c.name}, puts it in play and draws again.`);
      souls.push({ t: 'triggered', card: c.id });
    } else {
      drawn.push(moveCard(s, c.id, { zone: 'hand', side: player }));
    }
  }
  return { drawn, souls };
}

function draw(s: BattleState, source: Card, count: number) {
  const me = source.side;
  const { drawn, souls } = drawCards(s, me, count);
  source.changes.push(...drawn);
  const answers = abilityOf(defOf(source).text)?.drawsOffOpponentDraw;
  say(s, `${who(s, me)} draws ${drawn.length} with ${source.name}${answers ? `, because ${s.names[other(me)].replace(/^The/, 'the')} drew` : ''}.`);
  trigger(s, ...souls);
  if (alignOf(s, source) === 'neutral') return;
  const watcher = s.cards.find((c) => c.owner !== me && c.zone === 'territory' && abilityOf(defOf(c).text)?.drawsOffOpponentDraw);
  if (watcher && !isNegated(s, watcher.id)) {
    trigger(s, { t: 'triggered', card: watcher.id, effects: [{ do: 'choose', may: true, options: [{ do: 'draw', count: 1 }] }] });
  }
}

function peek(s: BattleState, task: Extract<Task, { t: 'peek' }>) {
  const source = s.cards[task.card];
  const top = s.decks[source.side].slice(0, task.look).map((id) => s.cards[id]);
  const takes = handRoom(s, source.side) ? top.filter((c) => defOf(c).kind !== 'lostSoul' && matches(s, c, task.what)) : [];
  ask(s, source.side, 'choice', `${source.name}: take one, and underdeck the rest.`, [
    ...takes.map((c) => move(`Take ${c.name}`, [c.id], { t: 'top', card: source.id, look: task.look, take: c.id })),
    move('Take nothing', [], { t: 'top', card: source.id, look: task.look }),
  ], source.id);
}

function takeTop(s: BattleState, task: Extract<Task, { t: 'top' }>) {
  const source = s.cards[task.card];
  const top = s.decks[source.side].slice(0, task.look);
  for (const id of top) {
    const to: Place = id === task.take ? { zone: 'hand', side: source.side } : { zone: 'deck', side: source.side, index: BOTTOM };
    source.changes.push(moveCard(s, id, to));
    // It is named as it is taken.
    if (id === task.take) s.cards[id].shown = true;
  }
  say(s, `${source.name} ${task.take === undefined ? 'takes nothing' : `takes ${s.cards[task.take].name}`} and underdecks the rest.`);
}

function archerAnswer(s: BattleState, task: Extract<Task, { t: 'archerAnswer' }>) {
  const [source, hero] = [s.cards[task.card], s.cards[task.target]];
  const accept: Task = { t: 'remove', card: source.id, targets: [hero.id], to: 'underdeck' };
  const instead = handOf(s, hero.owner).filter((c) => matches(s, c, { align: 'good' }));
  if (instead.length === 0) return push(s, accept);
  ask(s, hero.owner, 'choice', `${source.name}: underdeck ${hero.name}, or a good card from hand instead.`, [
    move(`Underdeck ${hero.name}`, [hero.id], accept),
    ...instead.map((c) => move(`Underdeck ${c.name} from hand instead`, [c.id], { t: 'log', line: `${who(s, hero.owner)} underdecks ${c.name} from hand instead.` }, { t: 'move', card: source.id, target: c.id, to: { zone: 'deck', side: c.owner, index: BOTTOM } })),
  ], source.id);
}

// ─── Taking cards out of battle, and special initiative ─────────────

/** The player who would be left with no character, if that is not whoever is doing it. */
function emptied(s: BattleState, source: Card, leaving: number[]): Player | undefined {
  const side = other(source.side);
  const there = charactersOf(s, side);
  return there.length > 0 && there.every((c) => leaving.includes(c.id)) ? side : undefined;
}

/** Offers special initiative if it applies. True when the removal has to wait for the answer. */
function specialInitiative(s: BattleState, source: Card, leaving: number[], again: Task): boolean {
  const player = emptied(s, source, leaving);
  if (player === undefined || defOf(source).kind === 'dominant') return false;
  const names = leaving.filter((id) => isCharacter(s.cards[id])).map((id) => s.cards[id].name).join(' and ');
  const answers = handOf(s, player).filter((c) => {
    if (!canUse(s, player, c)) return false;
    const [first] = effectsFor(c, source.id);
    // It has to negate the very card that is doing the removing.
    return first?.do === 'negate' && matches(s, source, first.what);
  });
  say(s, `${source.name} would leave ${whom(s, player)} with no character in battle.`);
  if (answers.length === 0) {
    say(s, `${who(s, player)} has nothing that can negate it.`);
    return false;
  }
  push(s, again);
  ask(s, player, 'specialInitiative', `${source.name} is about to remove ${names}. You may negate it.`, [
    ...answers.map((c) => move(`Play ${c.name} to negate ${source.name}`, [c.id], { t: 'playEnhancement', card: c.id, target: source.id })),
    move('Do not negate it', []),
  ], source.id);
  return true;
}

function remove(s: BattleState, task: Extract<Task, { t: 'remove' }>) {
  const source = s.cards[task.card];
  const targets = (Array.isArray(task.targets)
    ? task.targets.map((id) => s.cards[id]).filter(inPlay)
    : s.cards.filter((c) => c.zone === 'battle' && matches(s, c, task.targets as Filter))
  ).filter((c) => c.id === source.id || canTouch(s, source, c));
  const ids = targets.map((c) => c.id);
  if (!Array.isArray(task.targets) && !task.asked) {
    for (const c of s.cards) {
      if (c.zone === 'battle' && matches(s, c, task.targets) && !canTouch(s, source, c)) say(s, `${c.name} is protected from ${source.name}.`);
    }
  }
  if (!task.asked && specialInitiative(s, source, ids, { ...task, asked: true })) return;
  // Something played in special initiative discarded it halfway.
  if (!Array.isArray(task.targets) && source.zone === 'discard' && targets.length > 0) say(s, `${source.name} was discarded but not negated, so it still finishes.`);
  for (const c of targets) {
    // A weapon may already have gone with the character carrying it.
    if (!inPlay(c)) continue;
    const to: Place =
      task.to === 'underdeck' ? { zone: 'deck', side: c.owner, index: BOTTOM }
        : task.to === 'topdeck' ? { zone: 'deck', side: c.owner, index: 0 }
        : task.to === 'shuffle' ? { zone: 'deck', side: c.owner, searched: true }
          : { zone: task.to, side: c.owner };
    say(s, c === source ? (task.to === 'territory' ? `${who(s, c.side)} withdraws ${c.name} to territory.` : `${c.name} ${REMOVED_WORDS[task.to]}.`) : `${source.name} ${REMOVES[task.to][0]} ${c.name}${REMOVES[task.to][1]}.`);
    moveFor(s, source, c.id, to);
  }
}

/** What the card doing it does: the words before and after the card it does it to. */
const REMOVES: Record<RemoveTo, [string, string]> = {
  discard: ['discards', ''], underdeck: ['underdecks', ''], topdeck: ['topdecks', ''], hand: ['bounces', ' to hand'],
  shuffle: ['shuffles', ' into deck'], territory: ['withdraws', ' to territory'],
};
/** What a card does to itself. */
const REMOVED_WORDS: Record<RemoveTo, string> = {
  discard: 'is discarded', underdeck: 'is underdecked', topdeck: 'is topdecked', hand: 'is bounced to hand',
  shuffle: 'is shuffled into deck', territory: 'is withdrawn to territory',
};

function leave(s: BattleState, task: Extract<Task, { t: 'leave' }>) {
  const changes = task.changes.filter((ch): ch is MoveChange => ch.kind === 'move' && stillThere(s, ch));
  if (!task.asked && specialInitiative(s, s.cards[task.card], changes.map((ch) => ch.card), { ...task, asked: true })) return;
  const owner = s.cards[task.owner];
  for (const ch of changes) {
    (task.restoring ? owner.changes : owner.undone).push(reverse(s, ch));
    say(s, `  ${describeMove(s, ch.card)}`);
    const weapon = s.cards.find((w) => w.equippedTo === ch.card && w.zone === 'battle');
    if (weapon) moveCard(s, weapon.id, { zone: s.cards[ch.card].zone, side: weapon.owner, index: BOTTOM });
  }
}

// ─── The end of the battle ──────────────────────────────────────────

function resolve(s: BattleState) {
  s.onStep?.('ending');
  const them = other(s.active);
  const attackers = charactersOf(s, s.active);
  const defenders = charactersOf(s, them);
  let result: Outcome['winner'];
  let beaten: Card[] = [];
  const shield = defenders.find((c) => isProtectedFromHeroes(s, c));
  if (attackers.length === 0) result = 'defender';
  else if (defenders.length === 0) result = 'attacker';
  else {
    const { attackerBeaten, defenderBeaten, protectedOnly } = standing(s);
    result = attackerBeaten && defenderBeaten ? 'mutual destruction' : attackerBeaten ? 'defender' : defenderBeaten ? 'attacker' : 'stalemate';
    if (attackerBeaten) beaten = [...attackers];
    if (defenderBeaten) beaten = [...beaten, ...defenders];
    if (protectedOnly) beaten = [...beaten, ...defenders.filter((c) => !isProtectedFromHeroes(s, c))];
  }
  const souls = s.cards.filter((c) => c.zone === 'bondage' && c.owner === them);
  const rescued = (result === 'attacker' || result === 'mutual destruction') && souls.length > 0;
  s.outcome = { winner: result, rescued };

  if (beaten.length > 0) say(s, `Defeated and discarded: ${beaten.map((c) => c.name).join(', ')}.`);
  for (const c of beaten) {
    moveFor(s, c, c.id, { zone: 'discard', side: c.owner });
  }
  const noSoul = 'there is no Lost Soul to rescue';
  say(s, result === 'defender' ? `${who(s, them)} stops the attack.`
    : result === 'mutual destruction' ? `Both sides are defeated${rescued ? ', and the rescue still succeeds' : `, and ${noSoul}`}.`
      : result === 'attacker' ? `${who(s, s.active)} wins the battle${rescued ? '' : `, but ${noSoul}`}.`
        : shield ? `${shield.name} is protected from a Hero alone, so no Lost Soul is rescued.`
          : 'Stalemate: nobody is defeated, so no Lost Soul is rescued.');
  push(s, { t: 'settle', rescued });
}

/** A warrior without a weapon may keep one that was played: its player says which. */
function keepWeapon(s: BattleState): boolean {
  const loose = s.cards.filter((c) => c.zone === 'battle' && defOf(c).weapon && c.equippedTo === undefined);
  const pairs = loose.flatMap((w) => charactersOf(s, w.side)
    .filter((h) => h.owner === w.owner && defOf(h).warrior && sharesBrigade(h, w) && !s.cards.some((x) => x.equippedTo === h.id && inPlay(x)))
    .map((h) => ({ w, h })));
  if (pairs.length === 0) return false;
  push(s, { t: 'settle', rescued: s.outcome!.rescued });
  const keep = ({ w, h }: (typeof pairs)[number]): Task => ({ t: 'keepWeapon', weapon: w.id, holder: h.id });
  if (pairs.length === 1) push(s, keep(pairs[0]));
  else {
    const one = loose.length === 1;
    ask(s, loose[0].owner, 'keepWeapon', 'Choose who keeps a weapon.', pairs.map((p) =>
      move(`Equip ${p.w.name} to ${p.h.name}`, one ? [p.h.id] : [p.w.id, p.h.id], keep(p))), one ? loose[0].id : undefined);
  }
  return true;
}

function settle(s: BattleState, rescued: boolean) {
  if (keepWeapon(s)) return;
  const them = other(s.active);
  const souls = s.cards.filter((c) => c.zone === 'bondage' && c.owner === them);
  for (const c of s.cards.filter((x) => x.zone === 'battle')) {
    const home = isCharacter(c) || c.equippedTo !== undefined;
    moveCard(s, c.id, { zone: home ? 'territory' : 'discard', side: c.owner });
  }
  if (!rescued) {
    s.phase = 'done';
    return;
  }
  if (souls.length === 1) return push(s, { t: 'surrender', card: souls[0].id });
  ask(s, them, 'surrender', 'Choose the Lost Soul to give up.', souls.map((c) => move(`Give up ${c.name}`, [c.id], { t: 'surrender', card: c.id })));
}
