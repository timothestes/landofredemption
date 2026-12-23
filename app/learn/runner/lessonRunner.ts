// The lesson runner: given a lesson, how far the learner has got, and a plain
// snapshot of the table, it says what should happen next. Pure: no React, no
// network, no DOM, no timers. It never calls a reducer; it returns the action
// for the caller to carry out (through opponentDriver) and is asked again.
//
// How a caller uses it:
//
//   const out = runLesson(lesson, progress, table);
//   progress = out.progress;                    // always keep this
//   render out.tutor, out.highlight, out.gate, out.thinking
//   switch (out.next.kind) {
//     case 'wait':     nothing to do. Call runLesson again when the table
//                      changes, or after nextBubble() / noteMiss(). When
//                      out.tutor.showNext is set, the line has a Next button
//                      and the lesson is waiting for nextBubble().
//     case 'opponent': wait thinkingPauseMs(out.next.first, …), then
//                      runOpponentAction(out.next.action)
//     case 'setPhase': runOpponentAction(out.next.action), no pause
//     case 'repair':   runRepairs(out.next.repairs)
//     case 'linger':   wait lingerMs(…), then
//                      progress = finishOpponentStep(lesson, progress)
//   }
//   If the driver reports a rejected call: progress = failLesson(progress, failure).
//   Do not call runLesson again while one of those is still in flight.
//
// The pauses are in opponentPacing.ts. To pick a lesson up after a reload,
// start from the progress lessonResume.ts gives back instead of startProgress().
//
// All wording lives in the lesson data. Nothing in this file is shown to the
// learner.

import { battleSideOf, sideTotals, type BattleCardLike, type BattleSeat } from '@/app/play/lib/battleMath';
import { positiveLeaves } from './expectations';
import { seatCards } from './seatCards';
import { nextStepIndex, stepApplies, stepBefore } from './stepOrder';
import type {
  AllowedMove,
  Bubble,
  CardPart,
  CardRef,
  DoStep,
  Expectation,
  Lesson,
  LessonCard,
  LessonControl,
  LessonMenuItem,
  LessonTarget,
  LessonZone,
  Mood,
  OpponentAction,
  OpponentStep,
  Phase,
  SayStep,
  Seat,
  StartingBoard,
  Step,
  TableCard,
  TableRequest,
  TableSnapshot,
  ZoneRef,
} from '../lessons/types';
import {
  acrossTheTable,
  characterUnder,
  enhancementPlace,
  freeBattleSlot,
  isInRow,
  isOnACharacter,
  isSamePlace,
  isStackedInBattle,
  liesOn,
  type BattleRowCard,
} from './battleSlots';
import type { DriverAction, DriverFailure, RepairAction, TablePos } from './opponentDriver';
import { SOUL_TOKEN_NAME, baseName } from './repeatedNames';

/** Cards drawn at the start of every turn but the first. */
export const TURN_DRAW = 3;

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------

/** Where a card was when the current step began. */
export interface BaselineEntry {
  zone: string;
  ownerSeat: Seat;
  posX: number | null;
  posY: number | null;
}

/** By card id. Cards that were in a deck are left out; decks are checked against the script. */
export type Baseline = Record<string, BaselineEntry>;

/** Why a refused move of the phase bar was refused. */
export type MissReason = 'phase-back' | 'phase-skip' | 'phase-not-now';

export interface LessonProgress {
  stepIndex: number;
  /** Which bubble of a `say` step is showing. */
  bubbleIndex: number;
  /** The next opponent action of an `opponent` step. */
  actionIndex: number;
  /** That action has been handed to the caller; the runner is waiting to see it on the table. */
  actionSent: boolean;
  /** Next has been tapped on an `opponent` step that waits for it before its
   *  actions (`waitForNext: 'before'`): the actions may run. */
  nextTapped: boolean;
  /** Off-script attempts on this step. Picks the "not that one" line. */
  missCount: number;
  /** The card the last off-script attempt was on, when it was on a card. Picks a step's `notThisCard` line. */
  missCardId?: string;
  /** Why the last off-script attempt was refused, when it was a phase move
   *  (a lesson with `phaseRefusals` answers with that reason's line). */
  missReason?: MissReason;
  baseline: Baseline | null;
  /** Set when a scripted call was rejected. The lesson is stopped. */
  failure: DriverFailure | null;
  /** The route each branch so far took, by branch id: a route id, or 'main' when none matched. */
  routes: Record<string, string>;
  /**
   * Where the cards were when each step a rewind may go back to began (every
   * `to` of a `rewind` step), by step id. Kept from step to step, and through
   * the rewind itself, so the same trap can be put right again.
   */
  rewindBaselines: Record<string, Baseline>;
  /**
   * The routes rewinds took back, by branch id: the rewind forgets a route so
   * the choice can branch again, but the learner saw it (a `tookBack` branch
   * reads this). Absent until a rewind takes one back.
   */
  takenBack?: Record<string, string>;
}

function atStep(
  stepIndex: number,
  routes: Record<string, string>,
  rewindBaselines: Record<string, Baseline>,
  takenBack?: Record<string, string>,
): LessonProgress {
  return {
    stepIndex,
    bubbleIndex: 0,
    actionIndex: 0,
    actionSent: false,
    nextTapped: false,
    missCount: 0,
    baseline: null,
    failure: null,
    routes,
    rewindBaselines,
    ...(takenBack ? { takenBack } : {}),
  };
}

export function startProgress(): LessonProgress {
  return atStep(0, {}, {});
}

/** On to the next step that applies (see stepOrder.ts), with the routes taken so far. */
function moveOn(lesson: Lesson, progress: LessonProgress): LessonProgress {
  return atStep(nextStepIndex(lesson, progress.stepIndex, progress.routes), progress.routes, progress.rewindBaselines, progress.takenBack);
}

/**
 * How an `opponent` step stops for the learner, or null when it moves on by
 * itself. A stop needs a line to hang its Next button on: a step with no
 * `bubble` never stops.
 */
function stopOf(step: OpponentStep): 'before' | 'after' | null {
  return step.bubble ? (step.waitForNext ?? null) : null;
}

/** A `before` step that has not had its Next yet: nothing of it has been done. */
function awaitsNextFirst(step: OpponentStep, progress: LessonProgress): boolean {
  return stopOf(step) === 'before' && !progress.nextTapped && progress.actionIndex === 0;
}

/**
 * The learner tapped Next: on a `say` step's bubble, on the line of an
 * `opponent` step that stops for it (`waitForNext`), or on an optional `do`
 * step (moving on with nothing done). Anywhere else, and while such an
 * opponent step's actions are still landing, it changes nothing.
 */
export function nextBubble(lesson: Lesson, progress: LessonProgress): LessonProgress {
  const step = lesson.steps[progress.stepIndex];
  if (!step || progress.failure) return progress;
  if (step.kind === 'do') return step.optional ? moveOn(lesson, progress) : progress;
  if (step.kind === 'opponent') {
    if (awaitsNextFirst(step, progress)) return { ...progress, nextTapped: true };
    const landed = progress.actionIndex >= step.actions.length;
    return stopOf(step) === 'after' && landed ? moveOn(lesson, progress) : progress;
  }
  if (step.kind !== 'say') return progress;
  if (progress.bubbleIndex < step.bubbles.length - 1) {
    return { ...progress, bubbleIndex: progress.bubbleIndex + 1 };
  }
  return moveOn(lesson, progress);
}

/**
 * The learner tried something the gate refused. Tim says the next "not that
 * one" line, or the step's own line for `cardId` (the card that was tried)
 * when it has one. A refused phase move comes with its `reason`, and a lesson
 * with `phaseRefusals` answers with the reason's line instead.
 */
export function noteMiss(progress: LessonProgress, cardId?: string, reason?: MissReason): LessonProgress {
  return { ...progress, missCount: progress.missCount + 1, missCardId: cardId, missReason: reason };
}

/**
 * An opponent step's line has had its reading time (the caller waited out a
 * `linger`). Moves on to the next step; anywhere else it changes nothing.
 */
export function finishOpponentStep(lesson: Lesson, progress: LessonProgress): LessonProgress {
  const step = lesson.steps[progress.stepIndex];
  if (!step || step.kind !== 'opponent' || progress.failure) return progress;
  if (progress.actionIndex < step.actions.length) return progress;
  return moveOn(lesson, progress);
}

/** A scripted call was rejected. The lesson stops until it is restarted. */
export function failLesson(progress: LessonProgress, failure: DriverFailure): LessonProgress {
  return { ...progress, failure };
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

export interface TutorLine {
  text: string;
  mood: Mood;
  /** The bubble points at something: use the pointing pose. */
  pointing: boolean;
  /** Show a Next button, which calls nextBubble(): every bubble of a `say`
   *  step, and an `opponent` step's line while it is stopped (`waitForNext`). */
  showNext: boolean;
  /** The card to show in the card preview: the line's `preview`, or else the card it points at. */
  preview: CardRef | null;
  /** The line's gesture hint (Bubble.hint), or null. */
  hint: 'card-menu' | 'game-actions' | null;
  /** `false` when the table stays bright round the ring while this line is read (Bubble.dim); absent otherwise. */
  dim?: false;
}

export type ResolvedTarget =
  | { kind: 'card'; cardId: string; card: CardRef }
  /** The ones of the cards that are on the table, at least one. */
  | { kind: 'cards'; cardIds: string[] }
  | { kind: 'zone'; zone: LessonZone; seat: Seat }
  | { kind: 'control'; control: LessonControl }
  | { kind: 'battleTotals' }
  | { kind: 'battleBanner' }
  /** A card where a window over the table shows it, found by `data-lesson-card`. */
  | { kind: 'windowCard'; cardId: string; card: CardRef }
  /** A card close up, drawn from its image: it needs no card on the table. */
  | { kind: 'cardPart'; card: CardRef; part: CardPart };

/** What the learner may do right now. Everything not listed is off. */
export interface LessonGate {
  /** Cards that may be picked up, and the zones each may be dropped on. */
  moves: Array<{ cardId: string; cardName: string; to: ZoneRef[] }>;
  /** Controls that are live. */
  controls: LessonControl[];
  /** Cards whose menu may be opened, and the items that work there. */
  menus: Array<{ cardId: string; items: LessonMenuItem[] }>;
  /** Notes the learner may write on a card (the menu's "Negated" and "Paralyzed"). */
  notes: Array<{ cardId: string; text: string }>;
  /** The souls the soul chooser may give up. Absent: any. */
  souls?: string[];
  /** A card's ability searches the far seat's deck (Samuel's): the card it
   *  takes, while it is still in that deck. Its move is in `moves`. */
  search?: string;
  /** The phases the learner may move the phase bar to (lessons with
   *  `learnerRunsPhases`, on a step that expects a phase). Absent: the bar
   *  follows the `phase-bar` control, as in every other lesson. */
  phases?: Phase[];
}

export const EMPTY_GATE: LessonGate = { moves: [], controls: [], menus: [], notes: [] };

export function canPickUp(gate: LessonGate, cardId: string): boolean {
  return gate.moves.some((m) => m.cardId === cardId);
}

export function canDropOn(gate: LessonGate, cardId: string, zone: string, seat: Seat): boolean {
  return gate.moves.some((m) => m.cardId === cardId && m.to.some((z) => z.zone === zone && z.seat === seat));
}

export function isControlLive(gate: LessonGate, control: LessonControl): boolean {
  return gate.controls.includes(control);
}

export type NextMove =
  /** Nothing to carry out. Waiting on the learner, or on the table to catch up. */
  | { kind: 'wait' }
  /** Play this opponent action. `first`: it is its step's first action, which
   *  follows the longer "thinking" pause. */
  | { kind: 'opponent'; action: DriverAction; first: boolean }
  /** Move the turn bar. Same call as an opponent action, without the pause. */
  | { kind: 'setPhase'; action: DriverAction }
  /** Put off-script cards back. `silent`: Tim's line does not change. */
  | { kind: 'repair'; repairs: RepairAction[]; silent: boolean }
  /** Every action of an opponent step has landed. Leave its line up for the
   *  rest of its reading time, then call finishOpponentStep. */
  | { kind: 'linger' };

export interface RunnerOutput {
  /** The progress to keep. It differs from the input when the lesson moved on. */
  progress: LessonProgress;
  /** `loading`: the deal has not reached the table yet, a branch is waiting
   *  for the table to come to rest, or a rewind is putting the cards back
   *  (for those two, the line and the banner of the step before stay up).
   *  `stopped`: a scripted call was rejected. */
  status: 'loading' | 'say' | 'do' | 'opponent' | 'complete' | 'stopped';
  stepId: string | null;
  tutor: TutorLine | null;
  highlight: ResolvedTarget | null;
  gate: LessonGate;
  /** The lesson is waiting for the scripted opponent to act: an opponent
   *  step with an action still to land. Never set while a step acts out an
   *  ability (`abilityEffect`), or in a step the learner starts with Next
   *  (`waitForNext: 'before'`): nobody is deciding anything then. */
  thinking: boolean;
  /** The step's own line for the banner over the battle zone, or null to
   *  leave the table's there. */
  banner: string | null;
  next: NextMove;
  failure: DriverFailure | null;
}

// ---------------------------------------------------------------------------
// Reading the table
// ---------------------------------------------------------------------------

const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);
const refKey = (seat: Seat, name: string) => `${seat}:${name}`;

export type CardIndex = Map<string, TableCard>;

export function indexCards(table: TableSnapshot): CardIndex {
  const index: CardIndex = new Map();
  for (const c of table.cards) index.set(refKey(c.homeSeat, c.name), c);
  return index;
}

/** The live row for a (seat, name) reference, or undefined before the deal lands. */
export function findCard(table: TableSnapshot, ref: CardRef): TableCard | undefined {
  return table.cards.find((c) => c.homeSeat === ref.seat && c.name === ref.name);
}

/** The Lost Soul tokens made in a seat's Land of Bondage, wherever they are now. */
function soulTokensOf(table: TableSnapshot, seat: Seat): number {
  return table.cards.filter((c) => c.homeSeat === seat && baseName(c.name) === SOUL_TOKEN_NAME).length;
}

/** How many souls a seat has rescued. */
export function soulsRedeemed(table: TableSnapshot, seat: Seat): number {
  return table.cards.filter((c) => c.zone === 'land-of-redemption' && c.ownerSeat === seat).length;
}

function battleSide(card: TableCard, table: TableSnapshot): Seat {
  const side = battleSideOf({
    ownerSeat: String(card.ownerSeat) as BattleSeat,
    dbX: card.posX ?? 0,
    cardRelW: table.battleCardRelW,
    // battleSideOf reads only the three fields above.
    strength: '', toughness: '', brigade: '', cardType: '', specialAbility: '', isFlipped: false, cardName: card.name,
  });
  return side === '0' ? 0 : 1;
}

/**
 * Whether `seat`'s side is winning the open battle: it has a character there,
 * and the other side has none, or `seat` reaches the other side's toughness
 * (a tie defeats) while the other side falls short of `seat`'s. Numbers come
 * from the lesson decks by name, as `isCharacter` finds a card's type.
 */
function isBattleWinning(seat: Seat, table: TableSnapshot, lesson: Lesson): boolean {
  if (table.battleState !== 'active') return false;
  const inBattle = table.cards.filter((c) => c.zone === 'battle');
  const likes: BattleCardLike[] = inBattle.map((c) => {
    const def = seatCards(lesson.seats[c.homeSeat]).find((d) => d.name === c.name);
    return {
      ownerSeat: String(c.ownerSeat) as BattleSeat,
      dbX: c.posX ?? 0,
      cardRelW: table.battleCardRelW,
      strength: def?.strength ?? '',
      toughness: def?.toughness ?? '',
      brigade: '',
      cardType: def?.type ?? '',
      specialAbility: '',
      isFlipped: false,
      cardName: c.name,
    };
  });
  const hasCharacter = (side: Seat) =>
    inBattle.some((c) => battleSide(c, table) === side && isCharacter(lesson, c));
  const foe: Seat = seat === 0 ? 1 : 0;
  if (!hasCharacter(seat)) return false;
  if (!hasCharacter(foe)) return true;
  const mine = sideTotals(likes, String(seat) as BattleSeat);
  const theirs = sideTotals(likes, String(foe) as BattleSeat);
  return mine.str >= theirs.tgh && theirs.str < mine.tgh;
}

export function isMet(expectation: Expectation, table: TableSnapshot, cards: CardIndex, lesson: Lesson): boolean {
  switch (expectation.type) {
    case 'cardInZone': {
      const c = cards.get(refKey(expectation.card.seat, expectation.card.name));
      return !!c && c.zone === expectation.zone && c.ownerSeat === expectation.seat;
    }
    case 'cardInBattle': {
      const c = cards.get(refKey(expectation.card.seat, expectation.card.name));
      return !!c && c.zone === 'battle' && battleSide(c, table) === expectation.side;
    }
    case 'phase':
      // Where the learner runs their own phases they may jump ahead, which
      // meets a step for a phase jumped over. The opponent's are set exactly.
      return lesson.learnerRunsPhases && table.turnSeat === lesson.learnerSeat
        ? phaseAtOrAfter(table.phase, expectation.phase)
        : table.phase === expectation.phase;
    case 'turn':
      return table.turnSeat === expectation.seat;
    case 'battle':
      return table.battleState === (expectation.state === 'none' ? '' : expectation.state);
    case 'souls':
      return soulsRedeemed(table, expectation.seat) === expectation.count;
    case 'note': {
      const c = cards.get(refKey(expectation.card.seat, expectation.card.name));
      return !!c && c.note.trim().toLowerCase() === expectation.text.trim().toLowerCase();
    }
    case 'faceDown': {
      const c = cards.get(refKey(expectation.card.seat, expectation.card.name));
      return !!c && !!c.isFlipped === expectation.down;
    }
    case 'anyOf':
      return expectation.of.some((e) => isMet(e, table, cards, lesson));
    case 'allOf':
      return expectation.of.every((e) => isMet(e, table, cards, lesson));
    case 'not':
      return !isMet(expectation.of, table, cards, lesson);
    case 'battleWinning':
      return isBattleWinning(expectation.seat, table, lesson);
    case 'request': {
      const r = requestFrom(table, expectation.zone, expectation.from);
      return expectation.state === 'none' ? !r : r?.status === expectation.state;
    }
    case 'tookBack':
      // Read by a branch from the lesson's progress (see evaluate's branch), never from the table.
      return false;
    case 'initiativePassed':
      return !!passedInitiative(table, expectation.by);
  }
}

/**
 * The seat's request in that zone, if it has one: an ask for priority, or a
 * look through a deck. A request that carries out an action (lesson 3's
 * discard from the top of the deck) is not one of these.
 */
export function requestFrom(table: TableSnapshot, zone: string, seat: Seat): TableRequest | undefined {
  return table.requests?.find((r) => r.zone === zone && r.fromSeat === seat && r.action === '');
}

/**
 * The initiative `by` passed with "Your init", still open. The server records
 * a pass as the other seat's approved ask, marked 'pass'.
 */
function passedInitiative(table: TableSnapshot, by: Seat): TableRequest | undefined {
  return table.requests?.find((r) => r.zone === 'initiative' && r.action === 'pass' && r.status === 'approved' && r.fromSeat !== by);
}

function resolveTarget(target: LessonTarget | undefined, cards: CardIndex): ResolvedTarget | null {
  if (!target) return null;
  if (target.kind === 'cards') {
    const cardIds = target.cards.flatMap((ref) => cards.get(refKey(ref.seat, ref.name))?.id ?? []);
    return cardIds.length > 0 ? { kind: 'cards', cardIds } : null;
  }
  if (target.kind !== 'card' && target.kind !== 'windowCard') return target;
  const c = cards.get(refKey(target.card.seat, target.card.name));
  return c ? { kind: target.kind, cardId: c.id, card: target.card } : null;
}

function tutorLine(bubble: Bubble, showNext: boolean): TutorLine {
  const pointAt = bubble.pointAt;
  const pointsAtCard = pointAt?.kind === 'card' || pointAt?.kind === 'windowCard' || pointAt?.kind === 'cardPart';
  const preview = bubble.preview ?? (pointsAtCard ? pointAt.card : null);
  return {
    text: bubble.text,
    mood: bubble.mood,
    pointing: bubble.pointAt !== undefined,
    showNext,
    preview,
    hint: bubble.hint ?? null,
    ...(bubble.dim === false ? { dim: false as const } : {}),
  };
}

/**
 * For a step with nothing of its own to show (a branch waiting for the table
 * to come to rest, a rewind putting the cards back): the last line of the step
 * before it, and that step's banner, so Tim's bubble and the battle banner stay
 * as they were. There is nothing to tap on the line meanwhile.
 */
function lineBefore(lesson: Lesson, progress: LessonProgress, cards: CardIndex): Pick<RunnerOutput, 'tutor' | 'highlight' | 'banner'> {
  const before = stepBefore(lesson, progress);
  const bubble =
    before?.kind === 'say' ? before.bubbles[before.bubbles.length - 1]
      : before?.kind === 'do' || before?.kind === 'opponent' ? before.bubble
      : undefined;
  return {
    tutor: bubble ? tutorLine(bubble, false) : null,
    highlight: resolveTarget(bubble?.pointAt, cards),
    banner: before?.banner ?? null,
  };
}

// ---------------------------------------------------------------------------
// What the script says the decks should hold
// ---------------------------------------------------------------------------

/** The deck after `count` cards are drawn from the top. Lost Souls on the way go to the Land of Bondage and are replaced. */
function afterDraw(deck: LessonCard[], count: number): LessonCard[] {
  let drawn = 0;
  let i = 0;
  while (i < deck.length && drawn < count) {
    if (deck[i].type !== 'Lost Soul') drawn++;
    i++;
  }
  return deck.slice(i);
}

function endsTurn(step: Step): boolean {
  if (step.kind === 'do') return (step.allow.controls ?? []).includes('end-turn');
  if (step.kind === 'opponent') return step.actions.some((a) => a.type === 'endTurn');
  return false;
}

interface ScriptState {
  /** Whose turn it is when the step begins. */
  turnSeat: Seat;
  /** Each seat's deck when the step begins, top card first. */
  decks: [LessonCard[], LessonCard[]];
  /**
   * The seat whose deck changes during this step: the one whose turn begins
   * when the step ends a turn, or the learner in a step where a card's ability
   * has them draw.
   */
  drawsDuring: Seat | null;
}

/** Cards the learner draws by a card's ability during this step. */
function abilityDraws(step: Step | undefined): number {
  return step && step.kind === 'do' ? (step.draws ?? 0) : 0;
}

/**
 * Cards taken out of a deck during this step, by seat: by the script
 * (`fromDeck`), or by a card's ability the learner chooses from its menu.
 */
function takenFromDecks(step: Step | undefined): Array<{ seat: Seat; names: Set<string> }> {
  if (!step) return [];
  const lots =
    step.kind === 'opponent'
      ? step.actions.flatMap((a) => (a.type === 'fromDeck' ? [a.cards] : a.type === 'soulFromDeck' ? [[a.card]] : []))
      : step.kind === 'do'
        ? (step.allow.menu ?? []).flatMap((m) =>
            m.item !== 'ability' ? [] : [...(m.discards ? [m.discards] : []), ...(m.search ? [[m.search.card]] : [])])
      : [];
  const taken: Array<{ seat: Seat; names: Set<string> }> = [];
  for (const lot of lots) {
    for (const c of lot) {
      const entry = taken.find((t) => t.seat === c.seat);
      if (entry) entry.names.add(c.name);
      else taken.push({ seat: c.seat, names: new Set([c.name]) });
    }
  }
  return taken;
}

/**
 * Cards the learner puts on top of their owner's deck during this step, with
 * Top of Deck in a card menu. The last one named ends up on top.
 */
function topdeckedIn(step: Step | undefined): CardRef[] {
  return step?.kind === 'do' ? (step.allow.menu ?? []).filter((m) => m.item === 'top-of-deck').map((m) => m.card) : [];
}

/**
 * Cards sent to the bottom of their owner's deck during this step: by the
 * script (`underdeck`), or by the learner choosing Bottom of Deck from a card
 * menu. Each goes under its home seat's deck, in the order the step names them.
 */
function underdeckedIn(step: Step | undefined): CardRef[] {
  if (!step) return [];
  if (step.kind === 'opponent') return step.actions.flatMap((a) => (a.type === 'underdeck' ? [a.card] : []));
  if (step.kind === 'do') return (step.allow.menu ?? []).filter((m) => m.item === 'bottom-of-deck').map((m) => m.card);
  return [];
}

/**
 * Where the script has the turn and the decks when a step begins. The deal
 * and the draws are fixed by the lesson, so this needs no table; the steps of
 * a route not taken under `routes` never happened.
 */
export function scriptAt(lesson: Lesson, stepIndex: number, routes: Record<string, string> = {}): ScriptState {
  let turnSeat = lesson.firstSeat;
  const decks: [LessonCard[], LessonCard[]] = [
    afterDraw(lesson.seats[0].deck, lesson.seats[0].handSize),
    afterDraw(lesson.seats[1].deck, lesson.seats[1].handSize),
  ];
  const learner = lesson.learnerSeat;
  for (let i = 0; i < stepIndex && i < lesson.steps.length; i++) {
    const past = lesson.steps[i];
    if (!stepApplies(past, routes)) continue;
    decks[learner] = afterDraw(decks[learner], abilityDraws(past));
    for (const { seat, names } of takenFromDecks(past)) decks[seat] = decks[seat].filter((c) => !names.has(c.name));
    // Before the next turn's draw: a step can underdeck a card and end the turn.
    for (const ref of underdeckedIn(past)) {
      const card = lesson.seats[ref.seat].deck.find((c) => c.name === ref.name);
      if (card) decks[ref.seat] = [...decks[ref.seat], card];
    }
    for (const ref of topdeckedIn(past)) {
      const card = lesson.seats[ref.seat].deck.find((c) => c.name === ref.name);
      if (card) decks[ref.seat] = [card, ...decks[ref.seat]];
    }
    if (!endsTurn(past)) continue;
    turnSeat = other(turnSeat);
    decks[turnSeat] = afterDraw(decks[turnSeat], TURN_DRAW);
  }
  const step = lesson.steps[stepIndex];
  const drawsDuring =
    step && endsTurn(step) ? other(turnSeat)
      : abilityDraws(step) > 0 ? learner
      : (takenFromDecks(step)[0]?.seat ?? null);
  return { turnSeat, decks, drawsDuring };
}

/** Card names the script expects in a seat's deck when a step begins, top first. */
export function expectedDeck(lesson: Lesson, stepIndex: number, seat: Seat, routes: Record<string, string> = {}): string[] {
  return scriptAt(lesson, stepIndex, routes).decks[seat].map((c) => c.name);
}

/**
 * Cards that should be in a deck and are not, or are out of order, as
 * top-of-deck moves that put the deck right. Top-of-deck is the only way to
 * place a card in a deck, so everything above the deepest wrong card is put
 * back, deepest first. Cards the table still shows in a deck after the script
 * drew them are ignored: that is a snapshot that has not caught up.
 */
function deckRepairs(lesson: Lesson, progress: LessonProgress, table: TableSnapshot, cards: CardIndex): RepairAction[] {
  const script = scriptAt(lesson, progress.stepIndex, progress.routes);
  const repairs: RepairAction[] = [];
  for (const seat of [0, 1] as const) {
    // This seat's deck changes when the turn ends inside this step.
    if (script.drawsDuring === seat) continue;
    const expected = script.decks[seat].map((c) => c.name);
    const wanted = new Set(expected);
    const current = table.cards
      .filter((c) => c.zone === 'deck' && c.homeSeat === seat && c.ownerSeat === seat && wanted.has(c.name))
      .sort((a, b) => a.zoneIndex - b.zoneIndex)
      .map((c) => c.name);
    let matchingFromBottom = 0;
    while (
      matchingFromBottom < expected.length &&
      matchingFromBottom < current.length &&
      expected[expected.length - 1 - matchingFromBottom] === current[current.length - 1 - matchingFromBottom]
    ) {
      matchingFromBottom++;
    }
    for (let j = expected.length - matchingFromBottom - 1; j >= 0; j--) {
      const c = cards.get(refKey(seat, expected[j]));
      if (c) repairs.push({ type: 'toTopOfDeck', cardId: c.id });
    }
  }
  return repairs;
}

// ---------------------------------------------------------------------------
// Cards outside the decks: compared with where they were when the step began
// ---------------------------------------------------------------------------

function captureBaseline(table: TableSnapshot): Baseline {
  const baseline: Baseline = {};
  for (const c of table.cards) {
    if (c.zone === 'deck') continue;
    baseline[c.id] = { zone: c.zone, ownerSeat: c.ownerSeat, posX: c.posX, posY: c.posY };
  }
  return baseline;
}

/**
 * The rewind baselines once a step has taken its baseline. A step a rewind
 * may go back to keeps it there. So does the `do` step after a `say` step:
 * the learner may make its move early (see earlyDoStep), and then the `do`
 * step never begins, though the table is as it would have found it.
 */
function keptForRewinds(lesson: Lesson, progress: LessonProgress, step: Step, baseline: Baseline): Record<string, Baseline> {
  const next = step.kind === 'say' ? lesson.steps[nextStepIndex(lesson, progress.stepIndex, progress.routes)] : undefined;
  const ids = next?.kind === 'do' ? [step.id, next.id] : [step.id];
  const targets = ids.filter((id) => lesson.steps.some((s) => s.kind === 'rewind' && s.to === id));
  if (targets.length === 0) return progress.rewindBaselines;
  return { ...progress.rewindBaselines, ...Object.fromEntries(targets.map((id) => [id, baseline])) };
}

// The server never leaves a card in the battle zone once the battle is over.
// A snapshot that shows one is mid-update, and is no place to take a baseline.
function isSettled(table: TableSnapshot): boolean {
  return table.battleState !== '' || !table.cards.some((c) => c.zone === 'battle');
}

function isAllowedMove(moves: AllowedMove[], card: TableCard, from: BaselineEntry): boolean {
  return moves.some(
    (m) =>
      m.card.seat === card.homeSeat &&
      m.card.name === card.name &&
      m.from.zone === from.zone &&
      m.from.seat === from.ownerSeat &&
      m.to.zone === card.zone &&
      // In battle the destination seat is a side, which is checked separately.
      (card.zone === 'battle' || m.to.seat === card.ownerSeat),
  );
}

/**
 * A weapon attached to a warrior goes where he goes: the table moves the two
 * together and keeps them attached. So a weapon lying with its warrior is
 * never out of place by itself. If the warrior is, putting him back takes the
 * weapon along.
 */
function isWithItsWarrior(card: TableCard, table: TableSnapshot): boolean {
  if (!card.attachedTo) return false;
  const warrior = table.cards.find((c) => c.id === card.attachedTo);
  return !!warrior && warrior.zone === card.zone && warrior.ownerSeat === card.ownerSeat;
}

function strayCardRepairs(baseline: Baseline, table: TableSnapshot, allowed: AllowedMove[]): RepairAction[] {
  const repairs: RepairAction[] = [];
  for (const c of table.cards) {
    const from = baseline[c.id];
    if (!from) continue;
    if (c.zone === from.zone && c.ownerSeat === from.ownerSeat) continue;
    if (isAllowedMove(allowed, c, from)) continue;
    if (isWithItsWarrior(c, table)) continue;
    // A closed battle zone takes no cards; the server would redirect the move.
    if (from.zone === 'battle' && table.battleState !== 'active') continue;
    const across = from.zone === 'battle' && battleSide({ ...c, ownerSeat: from.ownerSeat, posX: from.posX }, table) !== from.ownerSeat;
    repairs.push({
      type: 'returnCard',
      cardId: c.id,
      toZone: from.zone,
      toSeat: from.ownerSeat,
      at: from.posX !== null && from.posY !== null ? { x: from.posX, y: from.posY } : null,
      ...(across ? { across: true as const } : {}),
    });
  }
  return repairs;
}

// ---------------------------------------------------------------------------
// Places in battle
// ---------------------------------------------------------------------------

/** Whether a card is a Hero or an Evil Character: one that stands in the row, not one played on another. */
function isCharacter(lesson: Lesson, card: TableCard): boolean {
  const type = seatCards(lesson.seats[card.homeSeat]).find((d) => d.name === card.name)?.type;
  return type === 'Hero' || type === 'Evil Character';
}

/**
 * A place in battle turned from the card owner's coordinates into `side`'s, or
 * back again. The two differ only for a Hero borrowed by a band, who fights
 * on the half across from its owner's.
 */
function turnedFor(side: Seat, card: TableCard, pos: TablePos, table: TableSnapshot): TablePos {
  return card.ownerSeat === side ? pos : acrossTheTable(pos, table.battleCardRelW, table.battleCardRelH);
}

/**
 * The other cards fighting on `side`, in that side's coordinates. A weapon
 * attached to a warrior is tucked behind him and takes no place of its own.
 */
function battleNeighbours(lesson: Lesson, card: TableCard, table: TableSnapshot, side: Seat): BattleRowCard[] {
  return table.cards
    .filter((c) => c.zone === 'battle' && battleSide(c, table) === side && c.id !== card.id && c.posX !== null && !c.attachedTo)
    .map((c) => ({ id: c.id, ...turnedFor(side, c, { x: c.posX as number, y: c.posY ?? 0 }, table), character: isCharacter(lesson, c) }));
}

/**
 * The card's place on `side` of the battle (see battleSlots.ts), in that
 * side's coordinates. A character takes the next place in the row. Anything
 * else goes on a character: `on` when the script names one, or else the one
 * the card was set down nearest to.
 */
function battlePlaceFor(lesson: Lesson, card: TableCard, table: TableSnapshot, on?: TableCard, side: Seat = card.ownerSeat): TablePos {
  const width = table.battleCardRelW;
  const others = battleNeighbours(lesson, card, table, side);
  // Where the card lies now, if it is in battle already.
  const here = card.zone === 'battle' && card.posX !== null && card.posY !== null
    ? turnedFor(side, card, { x: card.posX, y: card.posY }, table)
    : null;
  if (!isCharacter(lesson, card)) {
    const host = (on && others.find((o) => o.id === on.id)) ?? characterUnder(here ? here.x : null, others);
    return host ? enhancementPlace(host, others, width) : freeBattleSlot(others.map((o) => o.x), width);
  }
  // The cards lying on this character are its own: they do not take its place from it.
  const row = here ? others.filter((o) => o.character || !liesOn(o, here, width)) : others;
  return freeBattleSlot(row.map((o) => o.x), width);
}

/** A slide to a place on `side` of the battle (`place` in that side's coordinates). */
function slideTo(side: Seat, card: TableCard, place: TablePos, table: TableSnapshot): RepairAction {
  return {
    type: 'returnCard', cardId: card.id, toZone: 'battle', toSeat: card.ownerSeat, at: turnedFor(side, card, place, table),
    ...(side === card.ownerSeat ? {} : { across: true as const }),
  };
}

/**
 * A card the step wants in battle that is there but on the wrong half (the
 * learner dropped it across the middle, or a borrowed Hero short of it). It
 * is slid to its place on the half the step wants.
 */
export function wrongSideRepairs(lesson: Lesson, step: DoStep, table: TableSnapshot, cards: CardIndex): RepairAction[] {
  const repairs: RepairAction[] = [];
  for (const e of step.expect.flatMap(positiveLeaves)) {
    if (e.type !== 'cardInBattle') continue;
    const c = cards.get(refKey(e.card.seat, e.card.name));
    if (!c || c.zone !== 'battle' || battleSide(c, table) === e.side) continue;
    repairs.push(slideTo(e.side, c, battlePlaceFor(lesson, c, table, undefined, e.side), table));
  }
  return repairs;
}

/**
 * A card the step wanted in battle is there, wherever on their half the
 * learner let go of it. It is slid to its place: a character into the row
 * beside the others, an enhancement onto the character it was played on. A
 * card that is already in its place is left alone, and so is a character
 * already standing in the row: a Hero dropped on him moves, he does not (lesson
 * 6's band wants both Heroes, and moving both chased them round each other).
 * Each card's place counts the ones slid before it.
 */
export function tidyRepairs(lesson: Lesson, step: DoStep, table: TableSnapshot, cards: CardIndex): RepairAction[] {
  const repairs: RepairAction[] = [];
  let current = table;
  for (const e of step.expect.flatMap(positiveLeaves)) {
    if (e.type !== 'cardInBattle') continue;
    const named = cards.get(refKey(e.card.seat, e.card.name));
    const c = named && current.cards.find((x) => x.id === named.id);
    // A weapon attached to its warrior lies where the table tucks it.
    if (!c || c.zone !== 'battle' || c.posX === null || c.posY === null || c.attachedTo) continue;
    const here = turnedFor(e.side, c, { x: c.posX, y: c.posY }, current);
    const others = battleNeighbours(lesson, c, current, e.side);
    const character = isCharacter(lesson, c);
    if (character && isInRow(here)) continue;
    const on = e.on && cards.get(refKey(e.on.seat, e.on.name));
    if (!character && isOnACharacter(here, on ? others.filter((o) => o.id === on.id) : others, current.battleCardRelW)) continue;
    const place = battlePlaceFor(lesson, c, current, on, e.side);
    if (isSamePlace(here, place)) continue;
    // A row with no room left overlaps whatever is done: the card stays put.
    if (character && isStackedInBattle(place.x, others.map((o) => o.x), current.battleCardRelW)) continue;
    repairs.push(slideTo(e.side, c, place, current));
    const at = turnedFor(e.side, c, place, current);
    current = { ...current, cards: current.cards.map((x) => (x.id === c.id ? { ...x, posX: at.x, posY: at.y } : x)) };
  }
  return repairs;
}

// ---------------------------------------------------------------------------
// Opponent actions
// ---------------------------------------------------------------------------

function resolveAction(lesson: Lesson, action: OpponentAction, table: TableSnapshot, cards: CardIndex): DriverAction | null {
  const card = (ref: CardRef) => cards.get(refKey(ref.seat, ref.name));
  const id = (ref: CardRef) => card(ref)?.id;
  switch (action.type) {
    case 'playToTerritory': {
      const cardId = id(action.card);
      return cardId ? { type: 'playToTerritory', cardId, seat: action.card.seat, at: action.at } : null;
    }
    case 'attack': {
      const c = card(action.hero);
      return c ? { type: 'attack', cardId: c.id, at: action.at ?? battlePlaceFor(lesson, c, table) } : null;
    }
    case 'block': {
      const c = card(action.character);
      return c ? { type: 'block', cardId: c.id, at: action.at ?? battlePlaceFor(lesson, c, table) } : null;
    }
    case 'playEnhancement': {
      const c = card(action.card);
      if (!c) return null;
      const at = action.at ?? battlePlaceFor(lesson, c, table, card(action.on));
      return { type: 'playEnhancement', cardId: c.id, seat: action.card.seat, at };
    }
    case 'discard': {
      const cardId = id(action.card);
      return cardId ? { type: 'discard', cardId, seat: action.card.seat } : null;
    }
    case 'moveCard': {
      const c = card(action.card);
      if (!c) return null;
      const { zone, seat } = action.to;
      let at = action.at;
      if (!at && zone === 'battle') at = battlePlaceFor(lesson, c, table);
      // A character sent home from a battle goes back to the spot it left.
      const wentInFromThere = c.zone === 'battle' && c.originZone === 'territory' && c.ownerSeat === seat;
      if (!at && zone === 'territory' && wentInFromThere && c.originPosX !== null && c.originPosY !== null) {
        at = { x: c.originPosX, y: c.originPosY };
      }
      // A card in battle stays its owner's: naming a seat there would hand it over.
      return { type: 'moveCard', cardId: c.id, toZone: zone, toSeat: zone === 'battle' ? null : seat, at };
    }
    case 'setNote': {
      const cardId = id(action.card);
      return cardId ? { type: 'setNote', cardId, text: action.text } : null;
    }
    case 'flip': {
      // The reducer toggles: only a card that is not yet in the wanted state.
      const c = card(action.card);
      return c && !!c.isFlipped !== action.faceDown ? { type: 'flip', cardId: c.id, faceDown: action.faceDown } : null;
    }
    case 'equip': {
      const weaponId = id(action.weapon);
      const warriorId = id(action.on);
      return weaponId && warriorId ? { type: 'equip', weaponId, warriorId } : null;
    }
    case 'chooseSoul': {
      const cardId = id(action.soul);
      return cardId ? { type: 'chooseSoul', cardId } : null;
    }
    case 'fromDeck': {
      // Only the cards still in a deck: a reload can find some already moved.
      const left = action.cards.flatMap((ref) => {
        const c = card(ref);
        return c && c.zone === 'deck' ? [c.id] : [];
      });
      const seat = action.cards[0]?.seat;
      return left.length > 0 && seat !== undefined ? { type: 'fromDeck', cardIds: left, toZone: action.to, seat } : null;
    }
    case 'underdeck': {
      const cardId = id(action.card);
      return cardId ? { type: 'underdeck', cardId } : null;
    }
    case 'soulFromDeck': {
      const c = card(action.card);
      return c && c.zone === 'deck'
        ? { type: 'moveCard', cardId: c.id, toZone: 'land-of-bondage', toSeat: action.card.seat }
        : null;
    }
    case 'soulTokens': {
      // Only the ones still to make: a reload can find some already there.
      const missing = action.count - soulTokensOf(table, action.seat);
      return missing > 0 ? { type: 'soulTokens', seat: action.seat, count: missing } : null;
    }
    case 'requestPriority': {
      const seat: Seat = lesson.learnerSeat === 0 ? 1 : 0;
      return requestFrom(table, 'action-priority', seat) ? null : { type: 'requestPriority', seat };
    }
    case 'grantPriority': {
      // The learner's own ask. The learner's client closes it once granted.
      const r = requestFrom(table, 'action-priority', lesson.learnerSeat);
      return r?.status === 'pending' ? { type: 'grantPriority', requestId: r.id } : null;
    }
    case 'closePriority': {
      const r = requestFrom(table, 'action-priority', lesson.learnerSeat === 0 ? 1 : 0);
      return r?.status === 'approved' ? { type: 'closePriority', requestId: r.id } : null;
    }
    case 'takePassedInitiative': {
      // The pass is the opponent's approved ask, marked 'pass': closed as the seat that holds it.
      const r = passedInitiative(table, lesson.learnerSeat);
      return r ? { type: 'closePriority', requestId: r.id } : null;
    }
    case 'claimBattle':
    case 'concedeBattle':
    case 'setPhase':
    case 'endTurn':
      return action;
  }
}

/** Whether the table already shows the result of an opponent action. */
function isApplied(action: OpponentAction, table: TableSnapshot, cards: CardIndex, opponentSeat: Seat): boolean {
  const zoneOf = (ref: CardRef) => cards.get(refKey(ref.seat, ref.name))?.zone;
  switch (action.type) {
    case 'playToTerritory':
      return zoneOf(action.card) === 'territory';
    case 'attack':
      return zoneOf(action.hero) === 'battle';
    case 'block':
      return zoneOf(action.character) === 'battle';
    case 'playEnhancement':
      return zoneOf(action.card) === 'battle';
    case 'discard':
      return zoneOf(action.card) === 'discard';
    case 'moveCard': {
      const c = cards.get(refKey(action.card.seat, action.card.name));
      const { zone, seat } = action.to;
      // In battle a card keeps its owner, and a discard pile is always the card's own.
      return !!c && c.zone === zone && (zone === 'battle' || zone === 'discard' || c.ownerSeat === seat);
    }
    case 'setNote':
      // The table trims a note before it stores it.
      return cards.get(refKey(action.card.seat, action.card.name))?.note === action.text.trim();
    case 'flip': {
      const c = cards.get(refKey(action.card.seat, action.card.name));
      return !!c && !!c.isFlipped === action.faceDown;
    }
    case 'equip': {
      const weapon = cards.get(refKey(action.weapon.seat, action.weapon.name));
      const warrior = cards.get(refKey(action.on.seat, action.on.name));
      return !!weapon && !!warrior && weapon.attachedTo === warrior.id;
    }
    case 'chooseSoul':
      return zoneOf(action.soul) === 'land-of-redemption';
    case 'fromDeck':
      return action.cards.every((ref) => zoneOf(ref) === action.to);
    case 'underdeck': {
      // The table always puts it under the deck of the seat it was dealt to.
      const c = cards.get(refKey(action.card.seat, action.card.name));
      return !!c && c.zone === 'deck' && c.ownerSeat === c.homeSeat;
    }
    case 'soulFromDeck':
      return zoneOf(action.card) === 'land-of-bondage';
    case 'soulTokens':
      return soulTokensOf(table, action.seat) >= action.count;
    case 'requestPriority':
      return !!requestFrom(table, 'action-priority', opponentSeat);
    case 'grantPriority':
      // Granted (approved), or granted and already closed by the learner's client.
      return requestFrom(table, 'action-priority', opponentSeat === 0 ? 1 : 0)?.status !== 'pending';
    case 'closePriority':
      return !requestFrom(table, 'action-priority', opponentSeat);
    case 'takePassedInitiative':
      return !passedInitiative(table, opponentSeat === 0 ? 1 : 0);
    case 'claimBattle':
      return table.battleState !== 'active';
    case 'concedeBattle':
      return action.as === 'attacker' ? table.battleState === '' : table.battleState !== 'active';
    case 'setPhase':
      return table.phase === action.phase;
    case 'endTurn':
      return table.turnSeat !== opponentSeat;
  }
}

// ---------------------------------------------------------------------------
// The runner
// ---------------------------------------------------------------------------

type Evaluation = { kind: 'advance'; progress: LessonProgress } | { kind: 'settled'; output: RunnerOutput };

const advance = (progress: LessonProgress): Evaluation => ({ kind: 'advance', progress });

/** What is still to be done to put a mid-game board on the table, or null once it is there. */
function startMove(start: StartingBoard, table: TableSnapshot, cards: CardIndex): NextMove | null {
  const repairs = start.cards.flatMap(({ card, to }): RepairAction[] => {
    const c = cards.get(refKey(card.seat, card.name));
    if (!c || (c.zone === to.zone && c.ownerSeat === to.seat)) return [];
    return [{ type: 'returnCard', cardId: c.id, toZone: to.zone, toSeat: to.seat, at: null }];
  });
  if (repairs.length > 0) return { kind: 'repair', repairs, silent: true };
  return table.phase === start.phase ? null : { kind: 'setPhase', action: { type: 'setPhase', phase: start.phase } };
}

/** What is wrong with a lesson's starting board, in words: a card that is not dealt would leave the decks out of step. */
export function startingBoardProblems(lesson: Lesson): string[] {
  const left = scriptAt(lesson, 0).decks;
  return (lesson.start?.cards ?? []).flatMap(({ card, to }) => {
    const def = lesson.seats[card.seat].deck.find((c) => c.name === card.name);
    if (!def) return [`${card.name} is not in seat ${card.seat}'s deck`];
    if (left[card.seat].includes(def)) return [`${card.name} is not dealt`];
    if ((to.zone === 'land-of-redemption') !== (def.type === 'Lost Soul')) return [`${card.name} cannot start in ${to.zone}`];
    return [];
  });
}

function setPhaseMove(lesson: Lesson, step: Step, table: TableSnapshot): NextMove | null {
  if (!step.phase || table.phase === step.phase) return null;
  // The learner moves their own phase bar.
  if (lesson.learnerRunsPhases && table.turnSeat === lesson.learnerSeat) return null;
  // Leaving the battle phase closes an open battle and sends its cards home.
  if (table.phase === 'battle' && table.battleState !== '') return null;
  return { kind: 'setPhase', action: { type: 'setPhase', phase: step.phase } };
}

/**
 * The moves a step allows, those its menu items make included: "Bottom of
 * Deck" and "Top of Deck" move the card to its owner's deck. For telling a stray card from an
 * allowed one; the gate itself opens only the step's own moves.
 */
function allowedMoves(step: DoStep): AllowedMove[] {
  const fromMenu = (step.allow.menu ?? [])
    .filter((m) => m.item === 'bottom-of-deck' || m.item === 'top-of-deck')
    .map((m): AllowedMove => ({ card: m.card, from: m.from, to: { zone: 'deck', seat: m.card.seat } }));
  return [...(step.allow.moves ?? []), ...fromMenu];
}

function buildGate(lesson: Lesson, step: DoStep, cards: CardIndex): LessonGate {
  const moves: LessonGate['moves'] = [];
  const isAt = (c: TableCard | undefined, from: ZoneRef): c is TableCard =>
    !!c && c.zone === from.zone && c.ownerSeat === from.seat;
  // Only the step's own moves: a menu item is chosen from the card's menu,
  // and the card is not to be picked up (see the play gate's judgement).
  for (const m of step.allow.moves ?? []) {
    const c = cards.get(refKey(m.card.seat, m.card.name));
    if (!isAt(c, m.from)) continue;
    const existing = moves.find((x) => x.cardId === c.id);
    if (existing) existing.to.push(m.to);
    else moves.push({ cardId: c.id, cardName: c.name, to: [m.to] });
  }
  const menus: LessonGate['menus'] = [];
  const notes: LessonGate['notes'] = [];
  let search: string | undefined;
  for (const m of step.allow.menu ?? []) {
    const c = cards.get(refKey(m.card.seat, m.card.name));
    if (!isAt(c, m.from)) continue;
    const existing = menus.find((x) => x.cardId === c.id);
    if (existing) existing.items.push(m.item);
    else menus.push({ cardId: c.id, items: [m.item] });
    if (m.item === 'negated') notes.push({ cardId: c.id, text: 'Negated' });
    if (m.item === 'paralyzed') notes.push({ cardId: c.id, text: 'Paralyzed' });
    // The moves the ability makes: the table sends them once its request to
    // the far seat comes back approved (at once, in a lesson).
    for (const ref of m.item === 'ability' ? (m.discards ?? []) : []) {
      const d = cards.get(refKey(ref.seat, ref.name));
      if (isAt(d, { zone: 'deck', seat: ref.seat })) moves.push({ cardId: d.id, cardName: d.name, to: [{ zone: 'discard', seat: ref.seat }] });
    }
    // A search of the far seat's deck: the one card it takes, as a move while
    // it is still there. The card is named for the whole step: once it is out
    // of the deck, the table closes the search (and shuffles their deck).
    if (m.item === 'ability' && m.search) {
      const s = cards.get(refKey(m.search.card.seat, m.search.card.name));
      if (s) search = s.id;
      if (isAt(s, { zone: 'deck', seat: m.search.card.seat })) moves.push({ cardId: s.id, cardName: s.name, to: [m.search.to] });
    }
  }
  const gate: LessonGate = { moves, controls: [...(step.allow.controls ?? [])], menus, notes };
  if (search) gate.search = search;
  // The phase the step expects, and any after it up to Battle: the learner
  // may jump straight to Battle (Tim, 12/03). Discard waits for the battle.
  // `only` opens that phase alone. A step with a refusal line of its own and
  // no phase to expect opens none: a move ahead is then refused as a skip,
  // which that line answers (without it, as "not now", which it does not).
  const phase = step.expect.find((e) => e.type === 'phase');
  if (lesson.learnerRunsPhases && phase?.type === 'phase') gate.phases = phase.only ? [phase.phase] : phasesFrom(phase.phase);
  else if (lesson.learnerRunsPhases && step.phaseRefusal) gate.phases = [];
  if (step.allow.souls) {
    gate.souls = step.allow.souls.flatMap((ref) => {
      const c = cards.get(refKey(ref.seat, ref.name));
      return c && c.zone === 'land-of-bondage' ? [c.id] : [];
    });
  }
  return gate;
}

/**
 * The `do` step after a `say` step, once its moves are live, or null.
 *
 * Tim often rings a card a line or two before he asks for it to be moved
 * ("You hold an enhancement called Strength…"), and a ringed card looks ready
 * to move. So from the first bubble that points at one card, and that card is
 * the card of one of the next step's moves, the learner may make those moves
 * without waiting for the instruction. The moves stay live for the rest of
 * the `say` step. Before that bubble, and when the next step is anything
 * else, a `say` step allows nothing.
 *
 * A ringed Reserve counts the same when the next step takes a card out of it
 * ("So take something that can remove a character.", Tim, 12/09): its cards
 * cannot be ringed until the learner opens it, so the pile is what Tim rings.
 * Only the Reserve: a ringed hand or territory is not one card to move.
 */
function earlyDoStep(lesson: Lesson, step: SayStep, progress: LessonProgress): DoStep | null {
  const next = lesson.steps[nextStepIndex(lesson, progress.stepIndex, progress.routes)];
  if (!next || next.kind !== 'do') return null;
  const moves = next.allow.moves ?? [];
  const ringed = step.bubbles.slice(0, progress.bubbleIndex + 1).some((b) => {
    const at = b.pointAt;
    if (at?.kind === 'card') return moves.some((m) => m.card.seat === at.card.seat && m.card.name === at.card.name);
    return at?.kind === 'zone' && at.zone === 'reserve' && moves.some((m) => m.from.zone === 'reserve' && m.from.seat === at.seat);
  });
  return ringed ? next : null;
}

const PHASE_LABELS: Record<Phase, string> = {
  draw: 'Draw',
  upkeep: 'Upkeep',
  preparation: 'Preparation',
  battle: 'Battle',
  discard: 'Discard',
};
const PHASE_ORDER: Phase[] = ['draw', 'upkeep', 'preparation', 'battle', 'discard'];

/** `phase` and every phase after it, up to Battle (or `phase` alone when it comes after Battle). */
function phasesFrom(phase: Phase): Phase[] {
  const from = PHASE_ORDER.indexOf(phase);
  return PHASE_ORDER.slice(from, Math.max(from, PHASE_ORDER.indexOf('battle')) + 1);
}

/** Whether the table's phase is `phase` or one after it in the turn. */
function phaseAtOrAfter(current: string, phase: Phase): boolean {
  const now = PHASE_ORDER.indexOf(current as Phase);
  return now >= 0 && now >= PHASE_ORDER.indexOf(phase);
}

/** The label of the phase after the table's, for a refusal's `{next}`. After Discard comes End Turn. */
function nextPhaseLabel(phase: string): string {
  const next = PHASE_ORDER[PHASE_ORDER.indexOf(phase as Phase) + 1];
  return next ? PHASE_LABELS[next] : 'End Turn';
}

function doBubble(lesson: Lesson, step: DoStep, progress: LessonProgress, table: TableSnapshot, cards: CardIndex): Bubble {
  const { missCount, missCardId, missReason } = progress;
  if (missCount === 0) return step.bubble;
  // A step's own refusal line answers any refused phase move but "not now".
  const refusalPreview = step.refusalPreview ?? step.bubble.preview;
  if (step.phaseRefusal && missReason && missReason !== 'phase-not-now') {
    return { text: step.phaseRefusal, mood: 'question', pointAt: step.bubble.pointAt, preview: refusalPreview, hint: step.bubble.hint };
  }
  // A refused phase move has a line for its reason. "Not now" is the battle
  // still to finish, so it is said only with a card in the battle zone (the
  // table's battleState is 'active' for the whole Battle Phase); without one,
  // the step's own lines below answer.
  const battleOn = table.cards.some((c) => c.zone === 'battle');
  const refusal = missReason === 'phase-back' ? 'back' : missReason === 'phase-skip' ? 'skip' : missReason && battleOn ? 'notNow' : null;
  if (refusal && lesson.phaseRefusals) {
    const text = lesson.phaseRefusals[refusal].replace('{next}', nextPhaseLabel(table.phase));
    return { text, mood: 'question', pointAt: step.bubble.pointAt, preview: step.bubble.preview, hint: step.bubble.hint };
  }
  // The card that was tried may have a line of its own.
  const own = missCardId === undefined
    ? undefined
    : (step.notThisCard ?? []).find((n) => cards.get(refKey(n.card.seat, n.card.name))?.id === missCardId);
  if (!own && step.notThatOne.length === 0) return step.bubble;
  const text = own ? own.line : step.notThatOne[(missCount - 1) % step.notThatOne.length];
  return {
    text, mood: 'question', pointAt: step.bubble.pointAt, preview: own ? (own.preview ?? step.bubble.preview) : refusalPreview, hint: step.bubble.hint,
  };
}

function evaluate(lesson: Lesson, progress: LessonProgress, table: TableSnapshot): Evaluation {
  const settled = (output: Partial<RunnerOutput> & Pick<RunnerOutput, 'status'>, p = progress): Evaluation => ({
    kind: 'settled',
    output: {
      progress: p,
      stepId: lesson.steps[p.stepIndex]?.id ?? null,
      tutor: null,
      highlight: null,
      gate: EMPTY_GATE,
      thinking: false,
      banner: p.failure ? null : (lesson.steps[p.stepIndex]?.banner ?? null),
      next: { kind: 'wait' },
      failure: p.failure,
      ...output,
    },
  });

  const cards = indexCards(table);

  if (progress.failure) {
    return settled({
      status: 'stopped',
      tutor: tutorLine(lesson.stopped, false),
      highlight: resolveTarget(lesson.stopped.pointAt, cards),
    });
  }

  const dealt = lesson.seats.every((s, seat) => seatCards(s).every((c) => cards.has(refKey(seat as Seat, c.name))));
  if (!dealt) return settled({ status: 'loading' });

  // A lesson that begins mid-game: its board first, with nothing said. Only
  // before the first step has begun (its baseline is taken once this is done),
  // so a reload part-way through carries on, and one later never comes back.
  if (lesson.start && progress.stepIndex === 0 && !progress.baseline) {
    const next = startMove(lesson.start, table, cards);
    if (next) return settled({ status: 'loading', next });
  }

  const step = lesson.steps[progress.stepIndex];
  if (!step) return settled({ status: 'complete' });

  if (step.kind === 'complete') {
    return settled({
      status: 'complete',
      tutor: tutorLine(step.bubble, false),
      highlight: resolveTarget(step.bubble.pointAt, cards),
    });
  }

  if (step.kind === 'branch') {
    // Read only from a table at rest: a card half moved could pick the wrong
    // route. The next change of the table asks again.
    if (!isSettled(table)) return settled({ status: 'loading', ...lineBefore(lesson, progress, cards) });
    // A `tookBack` route reads the lesson's own memory, not the table.
    const takes = (r: (typeof step.routes)[number]) =>
      r.when.type === 'tookBack' ? progress.takenBack?.[r.when.branch] !== undefined : isMet(r.when, table, cards, lesson);
    const route = step.routes.find(takes)?.id ?? 'main';
    const routes = { ...progress.routes, [step.id]: route };
    return advance(atStep(nextStepIndex(lesson, progress.stepIndex, routes), routes, progress.rewindBaselines, progress.takenBack));
  }

  if (step.kind === 'rewind') {
    const to = lesson.steps.findIndex((s) => s.id === step.to);
    if (to < 0 || to >= progress.stepIndex) {
      throw new Error(`Lesson "${lesson.id}": rewind "${step.id}" goes to "${step.to}", which is not a step before it`);
    }
    // The cards go back under the line before, which stays up.
    const hold = (next: NextMove) => settled({ status: 'loading', ...lineBefore(lesson, progress, cards), next });
    if (!isSettled(table)) return hold({ kind: 'wait' });
    // Every card back where it lay when `to` began: out of a deck as well.
    // (No baseline only for a position saved before rewinds: nothing to put back.)
    const repairs = strayCardRepairs(progress.rewindBaselines[step.to] ?? {}, table, []);
    if (repairs.length > 0) return hold({ kind: 'repair', repairs, silent: true });
    // The branches after `to` pick their routes again.
    const branchIndex = (id: string) => lesson.steps.findIndex((s) => s.id === id);
    const routes = Object.fromEntries(Object.entries(progress.routes).filter(([branch]) => branchIndex(branch) < to));
    // ...but the lesson remembers what it took back (see LessonProgress.takenBack).
    const forgotten = Object.entries(progress.routes).filter(([branch, route]) => branchIndex(branch) >= to && route !== 'main');
    const takenBack = forgotten.length > 0 ? { ...progress.takenBack, ...Object.fromEntries(forgotten) } : progress.takenBack;
    return advance(atStep(to, routes, progress.rewindBaselines, takenBack));
  }

  if (step.kind === 'opponent') return evaluateOpponent(lesson, step, progress, table, cards, settled);

  // The step whose moves the learner may make now: this `do` step, or the
  // one after this `say` step once Tim has ringed its card (see earlyDoStep).
  const early = step.kind === 'say' ? earlyDoStep(lesson, step, progress) : null;
  const doing = step.kind === 'do' ? step : early;

  const bubbleFor = (p: LessonProgress): Bubble =>
    step.kind === 'say'
      ? step.bubbles[Math.min(p.bubbleIndex, step.bubbles.length - 1)]
      : doBubble(lesson, step, p, table, cards);
  const show = (p: LessonProgress, more: Partial<RunnerOutput> = {}): Evaluation => {
    const bubble = bubbleFor(p);
    return settled(
      {
        status: step.kind,
        tutor: tutorLine(bubble, step.kind === 'say' || (step.kind === 'do' && !!step.optional)),
        highlight: resolveTarget(bubble.pointAt, cards),
        ...more,
      },
      p,
    );
  };

  if (doing && doing.expect.every((e) => isMet(e, table, cards, lesson))) {
    const tidy = tidyRepairs(lesson, doing, table, cards);
    // A move made early is the `do` step done as well as this one.
    if (tidy.length === 0) return advance(early ? moveOn(lesson, moveOn(lesson, progress)) : moveOn(lesson, progress));
    // Done, but the card lies wherever the learner let go of it. It is slid
    // to its place first, under the line the learner has just followed.
    return show(progress, { next: { kind: 'repair', repairs: tidy, silent: true } });
  }

  // From here the lesson is waiting on the learner (Next, or the step's
  // action). First make sure the table is where the script left it.
  // A `say` step has no "not that one" line, so there the card just goes back.
  const missed = (): LessonProgress => (step.kind === 'do' ? noteMiss(progress) : progress);
  const silent = step.kind !== 'do';

  // An early move needs the phase its own step would have set.
  const phaseMove = setPhaseMove(lesson, early?.phase ? early : step, table);
  if (phaseMove) return show(progress, { next: phaseMove });

  const deck = deckRepairs(lesson, progress, table, cards);
  if (deck.length > 0) return show(missed(), { next: { kind: 'repair', repairs: deck, silent } });

  if (!progress.baseline) {
    if (!isSettled(table)) return show(progress);
    const baseline = captureBaseline(table);
    return advance({ ...progress, baseline, rewindBaselines: keptForRewinds(lesson, progress, step, baseline) });
  }

  if (doing) {
    const wrongSide = wrongSideRepairs(lesson, doing, table, cards);
    if (wrongSide.length > 0) return show(progress, { next: { kind: 'repair', repairs: wrongSide, silent: true } });
  }

  const stray = strayCardRepairs(progress.baseline, table, doing ? allowedMoves(doing) : []);
  if (stray.length > 0) return show(missed(), { next: { kind: 'repair', repairs: stray, silent } });

  if (!doing) return show(progress);
  const gate = buildGate(lesson, doing, cards);
  // Early, only the moves are live: a control, and a phase move, wait for their own step.
  const { phases: _phases, ...withoutPhases } = gate;
  return show(progress, { gate: early ? { ...withoutPhases, controls: [], menus: [], notes: [] } : gate });
}

function evaluateOpponent(
  lesson: Lesson,
  step: OpponentStep,
  progress: LessonProgress,
  table: TableSnapshot,
  cards: CardIndex,
  settled: (output: Partial<RunnerOutput> & Pick<RunnerOutput, 'status'>, p?: LessonProgress) => Evaluation,
): Evaluation {
  const stop = stopOf(step);
  const show = (p: LessonProgress, next: NextMove): Evaluation => {
    // Tim does not announce a move before it is on the table: the step's
    // line appears when its first action lands. Until then the learner sees
    // only that the opponent is thinking. A step that stops before its
    // actions is the exception: its line is what the learner taps Next on.
    const bubble = stop === 'before' || p.actionIndex > 0 || step.actions.length === 0 ? step.bubble : undefined;
    const landed = p.actionIndex >= step.actions.length;
    return settled(
      {
        status: 'opponent',
        tutor: bubble ? tutorLine(bubble, awaitsNextFirst(step, p) || (stop === 'after' && landed)) : null,
        highlight: resolveTarget(bubble?.pointAt, cards),
        // After a Next the move follows at once: there is no wait to explain.
        thinking: !step.abilityEffect && stop !== 'before' && !landed,
        next,
      },
      p,
    );
  };

  // The line and Next come first, with nothing done: not even the step's phase.
  if (awaitsNextFirst(step, progress)) return show(progress, { kind: 'wait' });

  if (progress.actionIndex >= step.actions.length) {
    // Next started this step, so there is not a second wait at its end.
    if (stop === 'before') return advance(moveOn(lesson, progress));
    // The line shows Next, and the lesson waits for nextBubble().
    if (stop === 'after') return show(progress, { kind: 'wait' });
    // The caller gives the line its reading time and then moves on with
    // finishOpponentStep.
    return show(progress, { kind: 'linger' });
  }

  // Checked before the step's phase: a lesson picked up after a reload can
  // find the action already on the table, and must not then go back and set
  // a phase the action has since moved on from.
  const action = step.actions[progress.actionIndex];
  if (isApplied(action, table, cards, other(lesson.learnerSeat))) {
    return advance({ ...progress, actionIndex: progress.actionIndex + 1, actionSent: false });
  }

  // The step's own phase is set once, before its first action. A setPhase
  // action later in the list is free to change it.
  if (progress.actionIndex === 0 && !progress.actionSent) {
    const phaseMove = setPhaseMove(lesson, step, table);
    if (phaseMove) return show(progress, phaseMove);
  }

  if (progress.actionSent) return show(progress, { kind: 'wait' });

  const resolved = resolveAction(lesson, action, table, cards);
  if (!resolved) return show(progress, { kind: 'wait' });
  // Acting out an ability is not a decision, and nor is a move the learner
  // has just asked for with Next: no long "thinking" pause.
  return show(
    { ...progress, actionSent: true },
    { kind: 'opponent', action: resolved, first: progress.actionIndex === 0 && !step.abilityEffect && stop !== 'before' },
  );
}

/**
 * What should happen next. Pure: the same lesson, progress and table always
 * give the same answer. See the top of this file for how to use the result.
 */
export function runLesson(lesson: Lesson, progress: LessonProgress, table: TableSnapshot): RunnerOutput {
  let current = progress;
  // Moving on (a met expectation, a finished opponent step, a fresh baseline)
  // needs nothing from the caller, so it is settled here. Each pass moves
  // strictly forward, so this ends well inside the bound.
  for (let i = 0; i < 10_000; i++) {
    const result = evaluate(lesson, current, table);
    if (result.kind === 'settled') return result.output;
    current = result.progress;
  }
  throw new Error(`Lesson "${lesson.id}" did not settle at step ${current.stepIndex}`);
}

/**
 * The moves this line opens to the learner, known from its first word. The
 * gate itself opens a moment later (the turn bar is moved first, and the
 * table is looked over), and until then `out.gate` is empty: these are the
 * moves of the step it will open for, this `do` step or the one after this
 * `say` step (see earlyDoStep). For whoever lays the table out around the
 * way a card will go; what the learner may do is still the gate's to say.
 */
export function movesInSight(lesson: Lesson, out: RunnerOutput, table: TableSnapshot): LessonGate['moves'] {
  if (out.gate.moves.length > 0) return out.gate.moves;
  const step = lesson.steps[out.progress.stepIndex];
  const doing =
    out.status === 'do' && step?.kind === 'do' ? step
      : out.status === 'say' && step?.kind === 'say' ? earlyDoStep(lesson, step, out.progress)
      : null;
  return doing ? buildGate(lesson, doing, indexCards(table)).moves : [];
}
