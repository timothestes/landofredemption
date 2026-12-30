'use client';

// The lesson layer: everything a "Learn to play" lesson puts on top of the
// play table. Baboony Tim's speech bubble, the ring around what he points at,
// the card he names (shown in the card preview beside the table), the note
// that the opponent is thinking, the completion screen, and the
// runner that reads the table, sets the gate and plays the far seat.
//
// The rules of the lesson are not here: the steps and every line Tim says are
// in app/learn/lessons, and what happens next is decided by the pure runner in
// app/learn/runner. This file measures the screen and wires those to the
// table. It also saves the runner's place as it goes, so a reload of the page
// picks the lesson up where it was (app/learn/runner/lessonResume.ts), and it
// lets the learner look back over the lines Tim has already said
// (app/learn/runner/lessonLines.ts), which changes nothing on the table.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { GameState } from '@/app/play/hooks/useGameState';
import { useInputMode } from '@/app/shared/hooks/useInputMode';
import { useCardPreview } from '@/app/goldfish/state/CardPreviewContext';
import CardCloseUp from '@/app/learn/components/CardCloseUp';
import { layOutCloseUp } from '@/app/learn/components/closeUpLayout';
import LessonComplete from '@/app/learn/components/LessonComplete';
import LessonHighlight, {
  isOnScreen,
  mergeOverlapping,
  ringTarget,
  sameRects,
  useFollowed,
  useLessonTargetRect,
  useLessonTargetRects,
} from '@/app/learn/components/LessonHighlight';
import OpponentThinking from '@/app/learn/components/OpponentThinking';
import TutorBubble, { TUTOR_BUBBLE_Z, type TutorBubbleProps } from '@/app/learn/components/TutorBubble';
import { preloadBaboonyTim } from '@/app/learn/components/baboonyTimFrames';
import { HOLD_MAX_MS, STILL_MS, isCalm, mayShowLine, moveMade } from '@/app/learn/components/lineHold';
import { dragWays, isCompactViewport, type Rect } from '@/app/learn/components/tutorBubblePlacement';
import { withLineEdits } from '@/app/learn/lessons/lineEdits';
import type { Lesson } from '@/app/learn/lessons/types';
import { cheersAt, linesBefore, resolveLineTarget } from '@/app/learn/runner/lessonLines';
import { EMPTY_GATE, movesInSight, type LessonProgress, type ResolvedTarget, type RunnerOutput } from '@/app/learn/runner/lessonRunner';
import {
  readSavedPosition,
  resumeProgress,
  samePosition,
  toSavedPosition,
  writeSavedPosition,
  type SavedPosition,
} from '@/app/learn/runner/lessonResume';
import { learnerHasReserve, reserveSearchMenus, seatCards } from '@/app/learn/runner/seatCards';
import { stepApplies, stepAt } from '@/app/learn/runner/stepOrder';
import { hintLine, hintTargets, STUCK_HINT_MS, stuckDelay } from '@/app/learn/runner/stuckHint';
import { makeTidier } from '@/app/learn/runner/territoryTidy';
import { useLessonRunner } from '@/app/learn/runner/useLessonRunner';
import { baseName } from '@/app/learn/runner/repeatedNames';
import { lessonAfter, plannedAfter, readyForFullGame } from '@/app/learn/lessonList';
import { LESSON_LIST, PLANNED_LIST } from '@/app/learn/lessons/registry';
import { startLesson } from '@/app/learn/startLesson';
import type { LessonCanvasHandle, TerritoryLayout } from './lessonCanvasHandle';
import type { LessonDenied, LessonGate, LessonSeat } from './lessonGate';
import { getLesson } from './lessonHost';
import { readLessonTable, type LessonTableSnapshot } from './lessonTable';
import { LessonDebugPanel, useLessonDebugFlag } from './LessonDebugPanel';
import { useLessonLineEdits } from './useLessonLineEdits';
import { useStuckHint } from './useStuckHint';

/**
 * Reducer calls for the script to play the far seat (and to put right
 * anything that got through). These go straight to the game server: they are
 * NOT checked against the gate. Each promise settles when the call has been
 * applied to the client cache, or rejects with the server's error.
 *
 * Card ids are card instance ids (string or bigint). Positions are strings,
 * as the reducers take them: owner-local 0 to 1, or '' to let the server
 * place the card.
 */
export interface LessonTableActions {
  /** `toSeat` names the seat that will own the card (sent as that seat's
   *  player id); null leaves the card with its owner. */
  moveCard: (cardId: string | bigint, toZone: string, posX: string, posY: string, toSeat: LessonSeat | null) => Promise<void>;
  /** Acts as the card's owner. Opens the battle if none is open. */
  enterBattle: (cardId: string | bigint, posX: string, posY: string) => Promise<void>;
  /** Acts as whoever's turn it is: the attacker claims the battle. */
  resolveBattle: () => Promise<void>;
  /** Acts as whoever's turn it is: closes the battle with no soul. */
  endBattle: () => Promise<void>;
  /** Acts as the seat that chooses (Type 1: the defender). */
  surrenderSoul: (cardId: string | bigint) => Promise<void>;
  /** Acts as the seat that does not own the soul. */
  rescueLostSoul: (cardId: string | bigint) => Promise<void>;
  /** Acts as whoever's turn it is. */
  setPhase: (phase: string) => Promise<void>;
  /** Acts as whoever's turn it is. */
  endTurn: () => Promise<void>;
  moveCardToTopOfDeck: (cardId: string | bigint) => Promise<void>;
  /** The card menu's "Bottom of Deck"; only the development fast-forward calls it. */
  moveCardToBottomOfDeck: (cardId: string | bigint) => Promise<void>;
  /** Writes the note on a card (at most 40 characters); '' clears it. */
  setNote: (cardId: string | bigint, text: string) => Promise<void>;
  /** Turns a card over (flip_card, a toggle). */
  flipCard: (cardId: string | bigint) => Promise<void>;
  /** Attaches a weapon to a warrior of the same seat (acts as their owner):
   *  the weapon joins him where he is and goes where he goes. */
  attachCard: (weaponId: string | bigint, warriorId: string | bigint) => Promise<void>;
  /** Makes one Lost Soul token in that seat's Land of Bondage (spawn_lost_soul,
   *  testament NT, sent with that seat's player id). */
  spawnLostSoul: (seat: LessonSeat) => Promise<void>;
  /** That seat asks the other for Action Priority (request_lesson_priority,
   *  sent with that seat's player id). */
  requestPriority: (seat: LessonSeat) => Promise<void>;
  /** The learner's seat gives the initiative to the other (pass_initiative, "Your init"). */
  passInitiative: (seat: LessonSeat) => Promise<void>;
  /** Grants a pending request (approve_zone_search). */
  approveRequest: (requestId: string) => Promise<void>;
  /** Closes an approved request (complete_zone_search, no shuffle). */
  completeRequest: (requestId: string) => Promise<void>;
  /** Puts a Territory's cards where Organize would: same cards, same attachments, new places. */
  layOutTerritory: (whose: 'learner' | 'opponent', layout: TerritoryLayout) => Promise<void>;
}

export interface LessonLayerProps {
  /** The lesson being taken, from the session parameters ('first-battle'). */
  lessonId: string;
  /**
   * The game the lesson is on: the code in the table's address and the game
   * row's id. The learner's place is saved for this game only, and a place
   * saved for it is where the lesson picks up.
   */
  gameCode: string;
  gameId: string;
  /**
   * The table, from the play page's useGameState. In a lesson `myPlayer` and
   * `myCards` are always the learner's and `opponentPlayer` /
   * `opponentCards` the scripted seat's, whoever's turn it is.
   */
  gameState: GameState;
  /** Reducer calls, ungated. See LessonTableActions. */
  actions: LessonTableActions;
  /** Where cards and zones are on screen, and when that changes. Null until
   *  the canvas has mounted. */
  canvas: LessonCanvasHandle | null;
  /**
   * What the learner may do. The table starts closed and stays closed until
   * this is called; pass `{ moves: [], controls: [] }` (or null) to close it
   * again. A new object re-renders the table, so one is passed only when the
   * gate changes.
   */
  setGate: (gate: LessonGate | null) => void;
  /** Delete the lesson game on the server. Resolves once it is gone. It does
   *  not navigate. */
  endLesson: () => Promise<void>;
}

// ---------------------------------------------------------------------------
// Measuring the screen
// ---------------------------------------------------------------------------

const toRect = (r: { x: number; y: number; width: number; height: number } | null): Rect | null =>
  r ? { left: r.x - window.scrollX, top: r.y - window.scrollY, width: r.width, height: r.height } : null;

const domRect = (selector: string): Rect | null => {
  const box = document.querySelector(selector)?.getBoundingClientRect();
  return box && box.width > 0 && box.height > 0
    ? { left: box.left, top: box.top, width: box.width, height: box.height }
    : null;
};

const domRects = (selector: string): Rect[] =>
  [...document.querySelectorAll(selector)].flatMap((el) => {
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.height > 0 ? [{ left: box.left, top: box.top, width: box.width, height: box.height }] : [];
  });

/**
 * The table's part of the screen, as [whole height, below the turn bar]: the
 * panel beside the table is left out of both. The first is what the highlight
 * dims (the turn bar's controls can be pointed at); the second is where the
 * bubble may sit.
 */
function measureTableArea(): Rect[] {
  if (typeof document === 'undefined') return [];
  const bar = document.querySelector('[data-phase-bar]')?.getBoundingClientRect();
  const panel = document.querySelector('[data-right-panel]')?.getBoundingClientRect();
  const top = bar ? bar.bottom : 48;
  const right = panel ? panel.left : window.innerWidth;
  return [
    { left: 0, top: 0, width: right, height: window.innerHeight },
    { left: 0, top, width: right, height: window.innerHeight - top },
  ];
}

/** On touch, the bar that comes up with the places a tapped card may go, and the name of that card on it. */
const PLACES_BAR = '[data-testid="destination-rail"]';
const PLACES_BAR_CARD = '[data-testid="destination-rail-card-name"]';
const PLACES_BAR_CANCEL = '[data-testid="destination-rail-cancel"]';
/** The left end of that bar: its Mine and Theirs buttons, and the first place. It comes up just above the hand. */
const PLACES_BAR_END = { width: 250, height: 54 };

/** Zones whose cards lie face up on the table, each with a place of its own. */
const OPEN_ZONES = ['territory', 'land-of-bondage', 'land-of-redemption'];
/** Zones the bubble keeps off as a whole, for both seats: the hands and the piles. */
const KEPT_ZONES = ['hand', 'deck', 'discard'];

/**
 * What the bubble keeps off besides its target: everything the learner may
 * need to see. That is both hands and both seats' piles, the open battle
 * zone, and every card lying on the table (the Lost Souls in both Lands of
 * Bondage, the characters in both territories, the rescued souls). What is
 * left for Tim is bare table. `spareHandOf` names a seat whose hand is left
 * out: the opponent's, while the learner may move a card. Card backs tell
 * the learner nothing, and on a full table they are the only room left that
 * is out of the card's way (see measureLanes).
 *
 * The cards on the learner's own side that the line has no use for are the
 * ones he may cover in a battle when he must: `idle`, not in this list.
 *
 * `usesBar`: a card may go somewhere that has a button on the bar of places,
 * not only into battle, where the learner taps the zone itself.
 *
 * On a phone the learner's piles are beside the strip he sits in for a
 * battle, and they are left out then too, for when a card in the middle of
 * the strip moves him: in the room left next to it a long line would run up
 * over the battle's totals and down over the hand. A line about a pile rings
 * it, and he keeps off what is ringed.
 */
function measureKeepClear(
  canvas: LessonCanvasHandle | null,
  table: LessonTableSnapshot | null,
  learnerSeat: LessonSeat,
  battleOpen: boolean,
  isTouch: boolean,
  spareHandOf: LessonSeat | null,
  idle: string[],
  usesBar: boolean,
): Rect[] {
  if (typeof document === 'undefined') return [];
  const rects: Array<Rect | null> = [
    ...([0, 1] as const).flatMap((seat) =>
      KEPT_ZONES.filter((zone) => (zone === 'hand' ? seat !== spareHandOf : !(isTouch && battleOpen && seat === learnerSeat)))
        .map((zone) => toRect(canvas?.getZoneRect(zone, seat) ?? null))),
    battleOpen ? toRect(canvas?.getZoneRect('battle', 0) ?? null) : null,
    ...(table?.cards ?? [])
      .filter((c) => OPEN_ZONES.includes(c.zone) && !idle.includes(c.id))
      .map((c) => toRect(canvas?.getCardRect(c.id) ?? null)),
  ];
  if (isTouch) {
    rects.push(domRect('[data-testid="touch-controls"]'));
    // The bar of places a tapped card may go. It comes up right where he sits
    // for a battle, and most of it is bare, so there he keeps off only what
    // the learner may want on it. Off its first buttons from the line's first
    // word, so that it is not the tap that moves him.
    if (!battleOpen) rects.push(domRect(PLACES_BAR));
    else if (!usesBar) rects.push(domRect(PLACES_BAR_CANCEL));
    else {
      rects.push(...domRects(`${PLACES_BAR} button, ${PLACES_BAR_CARD}`));
      const hand = toRect(canvas?.getZoneRect('hand', spareHandOf === 0 ? 1 : 0) ?? null);
      if (hand) rects.push({ left: hand.left, top: hand.top - PLACES_BAR_END.height, ...PLACES_BAR_END });
    }
  }
  return rects.filter((r): r is Rect => r !== null);
}

/** A card the learner may move, and the zones it may be dropped on. */
interface OpenMove {
  cardId: string;
  to: Array<{ zone: string; seat: LessonSeat }>;
}

/**
 * The moves a line opens to the learner, as the table stands now. A line is
 * said a moment before its gate opens (the turn bar is moved first), so they
 * count from the line's first word (see movesInSight), and the bubble does
 * not take one place for the line and another when the gate opens. They are
 * read off the table and not off the line's own gate, which still lists a
 * card for a moment after the learner has moved it.
 */
function openMoves(lesson: Lesson | null, out: RunnerOutput | null, table: LessonTableSnapshot | null): OpenMove[] {
  return lesson && out && table ? movesInSight(lesson, { ...out, gate: EMPTY_GATE }, table) : [];
}

/**
 * The ways each card that may be moved can be dragged to each place it may
 * go (see dragWays). The bubble leaves one way of each clear when it can, so
 * the learner never has to drag a card through Tim.
 */
function measureWays(canvas: LessonCanvasHandle | null, moves: OpenMove[], learnerSeat: LessonSeat): Rect[][][] {
  if (!canvas || typeof document === 'undefined') return [];
  return moves.flatMap((move) => {
    const card = toRect(canvas.getCardRect(move.cardId));
    return move.to.map((to) => {
      const zone = toRect(canvas.getZoneRect(to.zone, to.seat));
      // A card goes into its own side's half of the battle zone, and the
      // table shows every player their own half on the right.
      const place = zone && to.zone === 'battle'
        ? { ...zone, left: to.seat === learnerSeat ? zone.left + zone.width / 2 : zone.left, width: zone.width / 2 }
        : zone;
      return dragWays(card, place);
    });
  });
}

/**
 * The strip under the battle zone, down to the learner's hand: their
 * territory and their Land of Bondage, as they are while a battle is open.
 * Tim's seat for a battle is here when there is room. Empty until the canvas
 * can say.
 */
function measureBattleRoom(canvas: LessonCanvasHandle | null, learnerSeat: LessonSeat): Rect[] {
  if (!canvas || typeof document === 'undefined') return [];
  const zone = toRect(canvas.getZoneRect('battle', learnerSeat));
  const hand = toRect(canvas.getZoneRect('hand', learnerSeat));
  if (!zone || !hand) return [];
  const top = zone.top + zone.height;
  return [{ left: zone.left, top, width: zone.width, height: Math.max(0, hand.top - top) }];
}

const sameWays = (a: Rect[][][], b: Rect[][][]) =>
  a.length === b.length &&
  a.every((ways, i) => ways.length === b[i].length && ways.every((way, j) => sameRects(way, b[i][j])));

/**
 * True while a mouse button or a finger is down anywhere on the page: a card
 * may be being dragged. With `onTable`, only a press on the table's own
 * canvas counts, not one on Tim's buttons or the bars around the table.
 */
function usePointerDown(onTable = false): boolean {
  const [down, setDown] = useState(false);
  useEffect(() => {
    const press = (e: PointerEvent) => {
      if (!onTable || e.target instanceof HTMLCanvasElement) setDown(true);
    };
    const release = () => setDown(false);
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('pointerup', release, true);
    window.addEventListener('pointercancel', release, true);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('pointerup', release, true);
      window.removeEventListener('pointercancel', release, true);
      window.removeEventListener('blur', release);
    };
  }, [onTable]);
  return down;
}

/** Zones where the table draws every card by itself: each has a place of its own on screen. */
const SEEN_ZONES = [...OPEN_ZONES, 'hand', 'battle'];
const NOWHERE: Rect = { left: 0, top: 0, width: 0, height: 0 };

/**
 * Where everything on the table is that a bubble or a ring could be placed
 * by, whatever line is up: the table's own area, the zones, every card lying
 * in the open, the battle's totals and banner, and the controls a line can
 * point at. Null while the table cannot say: the canvas has not been laid
 * out, a card the table says is in the open has not been drawn yet (one still
 * on its way from a deck to a hand), or a card is travelling between places.
 */
function measureTable(
  canvas: LessonCanvasHandle | null,
  table: LessonTableSnapshot | null,
  learnerSeat: LessonSeat,
): Rect[] | null {
  if (typeof document === 'undefined' || !canvas || !table || !canvas.getZoneRect('hand', learnerSeat)) return null;
  if (document.querySelector('[data-traveling-card]')) return null;
  const rects: Rect[] = measureTableArea();
  for (const seat of [0, 1] as const) {
    for (const zone of [...KEPT_ZONES, 'territory', 'battle']) rects.push(toRect(canvas.getZoneRect(zone, seat)) ?? NOWHERE);
  }
  for (const card of table.cards) {
    if (!SEEN_ZONES.includes(card.zone)) continue;
    const rect = toRect(canvas.getCardRect(card.id));
    if (!rect) return null;
    rects.push(rect);
  }
  rects.push(toRect(canvas.getBattleTotalsRect()) ?? NOWHERE, toRect(canvas.getBattleBannerRect()) ?? NOWHERE);
  for (const el of Array.from(document.querySelectorAll('[data-lesson-target], [data-soul-chooser]'))) {
    const box = el.getBoundingClientRect();
    rects.push({ left: box.left, top: box.top, width: box.width, height: box.height });
  }
  return rects;
}

/** After a sign that something may have moved, the table is read every frame for this long (a glide is 200 ms). */
const WATCH_MS = 320;
/** And it is read this often besides: a control can appear with no sign from the canvas. */
const WATCH_EVERY_MS = 250;

interface TableRest {
  /** Read the table now. Anything that has moved since the last reading counts as moving now. */
  read: () => void;
  /** How long it is since anything was last seen to move. */
  stillMs: (now: number) => number;
}

/**
 * When anything on the table last moved, kept up to date for the whole
 * lesson, so that a new line can be shown at once when nothing has (see
 * lineHold). `measure` gives every rect that counts, or null while the table
 * cannot say, which counts as moving. It is read when the canvas says rects
 * may have changed and for a few frames after (its glides send no signal), a
 * few times a second besides, and whenever the caller asks. `moving` is the
 * same thing as state, for drawing by.
 */
function useTableRest(canvas: LessonCanvasHandle | null, measure: () => Rect[] | null): { rest: TableRest; moving: boolean } {
  const measureRef = useRef(measure);
  measureRef.current = measure;
  const seen = useRef<{ rects: Rect[] | null; movedAt: number; movingSince: number | null }>({
    rects: null, movedAt: 0, movingSince: null,
  });
  // For whoever draws by it: true from the first sign of movement until the
  // table is at rest again. A table that never rests stops counting as moving.
  const [moving, setMoving] = useState(false);
  const rest = useMemo<TableRest>(() => ({
    read: () => {
      const now = performance.now();
      const rects = measureRef.current();
      const s = seen.current;
      if (!rects || !s.rects || !sameRects(s.rects, rects)) {
        s.movedAt = now;
        s.movingSince ??= now;
      } else if (now - s.movedAt >= STILL_MS) {
        s.movingSince = null;
      }
      s.rects = rects;
      setMoving(s.movingSince !== null && now - s.movingSince < HOLD_MAX_MS);
    },
    stillMs: (now) => now - seen.current.movedAt,
  }), []);

  useEffect(() => {
    let frame = 0;
    let until = 0;
    const watch = () => {
      frame = 0;
      const before = seen.current.movedAt;
      rest.read();
      if (seen.current.movedAt !== before) until = performance.now() + WATCH_MS;
      if (performance.now() < until) frame = requestAnimationFrame(watch);
    };
    const signal = () => {
      until = performance.now() + WATCH_MS;
      if (!frame) frame = requestAnimationFrame(watch);
    };
    signal();
    const unsubscribe = canvas?.subscribe(signal);
    window.addEventListener('resize', signal);
    const timer = setInterval(() => {
      if (!frame) watch();
    }, WATCH_EVERY_MS);
    return () => {
      unsubscribe?.();
      window.removeEventListener('resize', signal);
      clearInterval(timer);
      cancelAnimationFrame(frame);
    };
  }, [canvas, rest]);
  return { rest, moving };
}

/** Room left under the opponent's hand count for the count itself. */
const HAND_LABEL_PX = 18;

/**
 * What the "Opponent is thinking" note needs to know about the opponent's
 * side of the table, as [their half of the playing field, their hand strip,
 * the gap under their hand count, ...their cards]. Empty until the canvas can
 * say. The half is everything between the turn bar and the battle zone,
 * without the column of piles at the side. The gap is the bit of that column
 * between the hand count and the first pile: wide enough for the note on a
 * desktop, too narrow on a phone (the note then finds room on the field).
 */
function measureOpponentSide(
  canvas: LessonCanvasHandle | null,
  table: LessonTableSnapshot | null,
  opponentSeat: LessonSeat,
  tableArea: Rect | null,
): Rect[] {
  if (!canvas || !table || !tableArea) return [];
  const zone = (name: string) => toRect(canvas.getZoneRect(name, opponentSeat));
  const [territory, hand, battle, discard, redemption] = ['territory', 'hand', 'battle', 'discard', 'land-of-redemption'].map(zone);
  if (!territory || !hand || !battle) return [];
  const half: Rect = { left: territory.left, top: tableArea.top, width: territory.width, height: battle.top - tableArea.top };
  const gapTop = hand.top + HAND_LABEL_PX;
  const gap: Rect =
    discard && redemption
      ? { left: redemption.left, top: gapTop, width: redemption.width, height: discard.top - gapTop }
      : { left: 0, top: 0, width: 0, height: 0 };
  const cards = table.cards
    .filter((c) => c.ownerSeat === opponentSeat && ['hand', 'territory', 'land-of-bondage'].includes(c.zone))
    .map((c) => toRect(canvas.getCardRect(c.id)))
    .filter((r): r is Rect => r !== null);
  return [half, hand, gap, ...cards];
}

/** What the "Opponent is thinking" note never covers, besides Tim's bubble and his target. */
function measureThinkingKeepOff(canvas: LessonCanvasHandle | null, learnerSeat: LessonSeat, isTouch: boolean): Rect[] {
  if (typeof document === 'undefined') return [];
  const rects: Array<Rect | null> = [
    // Where the battle is, or will be when the opponent's move opens it.
    toRect(canvas?.getZoneRect('battle', learnerSeat) ?? null),
  ];
  if (isTouch) rects.push(domRect('[data-testid="touch-controls"]'), domRect('[data-testid="destination-rail"]'));
  return rects.filter((r): r is Rect => r !== null);
}

/**
 * Where Tim's bubble is, read every frame while `active`, and null until it
 * is on screen. He sits through the opponent's thinking, his balloon comes
 * back in the middle of it (just after their first move), and he may have to
 * change place then. The note has to be out from under him and his balloon
 * the whole time, so the few-times-a-second reading the rest of this layer
 * uses is too slow here. The box keeps the balloon's room while he is quiet,
 * so the note does not have to step aside when it comes back.
 */
function useBubbleRect(active: boolean): Rect | null {
  const [rect, setRect] = useState<Rect | null>(null);
  const read = useCallback(() => {
    const el = document.querySelector<HTMLElement>('[data-lesson-bubble]');
    const next = el && el.style.visibility !== 'hidden' ? domRect('[data-lesson-bubble]') : null;
    setRect((prev) => (prev === next || (prev && next && sameRects([prev], [next])) ? prev : next));
  }, []);
  useEffect(() => {
    if (!active) {
      setRect(null);
      return;
    }
    let frame = 0;
    const tick = () => {
      read();
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [active, read]);
  // The layer has just handed the bubble somewhere new to sit (a new line, a
  // new target): read that before it is painted, so the note moves with it.
  useLayoutEffect(() => {
    if (active) read();
  });
  return active ? rect : null;
}

// ---------------------------------------------------------------------------
// The layer
// ---------------------------------------------------------------------------

export function LessonLayer({ lessonId, gameCode, gameId, gameState, actions, canvas, setGate, endLesson }: LessonLayerProps) {
  const router = useRouter();
  const debugMode = useLessonDebugFlag();
  const debug = debugMode !== 'off';
  const isTouch = useInputMode() === 'touch';
  // The script as written, and as played: with the site owner's rewordings
  // from /admin/lessons laid over it, once they have been read (or given up).
  const scriptLesson = useMemo(() => getLesson(lessonId), [lessonId]);
  const lineEdits = useLessonLineEdits(lessonId);
  const lesson = useMemo(
    () => (scriptLesson && lineEdits ? withLineEdits(scriptLesson, lineEdits) : scriptLesson),
    [scriptLesson, lineEdits],
  );
  const learnerSeat: LessonSeat = lesson?.learnerSeat ?? 0;
  const reserveOpen = !!lesson && learnerHasReserve(lesson);
  const battleButtonsWhenAsked = lesson?.battleButtonsWhenAsked;
  const opponentSeat: LessonSeat = learnerSeat === 0 ? 1 : 0;

  // ---- The learner's place, kept across a reload ----
  // Read once, when the layer mounts: a place saved for this very game (and
  // this very script) is where the runner starts. From then on every change
  // of place is saved. The place names the script as written, not as
  // reworded, so a line edited on /admin/lessons never sends a learner back
  // to the start (the play page checks the place against the same script).
  const [resumeFrom] = useState(() =>
    scriptLesson ? resumeProgress(scriptLesson, { code: gameCode, gameId }, readSavedPosition(scriptLesson.id)) : null,
  );
  const lastSavedRef = useRef<SavedPosition | null>(null);
  const savePlace = useCallback((progress: LessonProgress) => {
    if (!scriptLesson) return;
    const position = toSavedPosition(scriptLesson, { code: gameCode, gameId }, progress, Date.now());
    if (lastSavedRef.current && samePosition(lastSavedRef.current, position)) return;
    lastSavedRef.current = position;
    writeSavedPosition(position);
  }, [scriptLesson, gameCode, gameId]);

  // Every mascot frame is loaded before Tim says a word, so a change of mood
  // never flashes. A slow network does not hold the lesson for ever.
  const [framesReady, setFramesReady] = useState(false);
  useEffect(() => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      setFramesReady(true);
    };
    preloadBaboonyTim().then(finish, finish);
    const giveUp = setTimeout(finish, 4000);
    return () => {
      done = true;
      clearTimeout(giveUp);
    };
  }, []);

  // Development: the debug panel can take the gate off the runner.
  const [manual, setManual] = useState(false);
  const [denied, setDenied] = useState<LessonDenied[]>([]);
  const clearDenied = useCallback(() => setDenied([]), []);

  const table = readLessonTable(gameState, canvas?.getBattleCardRelWidth() ?? 0, canvas?.getBattleCardRelHeight() ?? 0);
  // Both Territories lay themselves out as Organize would (there is no button
  // in a lesson), and never under a card the learner is holding.
  const cardHeldRef = useRef(false);
  const tidy = useMemo(
    () => canvas
      ? makeTidier({
          layoutOf: canvas.getTerritoryLayout,
          send: ({ seat, layout }) => actions.layOutTerritory(seat === learnerSeat ? 'learner' : 'opponent', layout),
          held: () => cardHeldRef.current,
        })
      : undefined,
    [canvas, actions, learnerSeat],
  );
  // Tim says nothing until his frames and the lesson's edited lines are in.
  const runner = useLessonRunner(lesson, table, actions, manual || !framesReady || !lineEdits, {
    resumeFrom,
    onProgress: savePlace,
    tidy,
  });
  const { out, miss } = runner;

  // ---- The gate follows the runner ----
  const onDenied = useCallback((what: LessonDenied) => {
    if (debug) setDenied((d) => [...d.slice(-49), what]);
    // The card that was tried goes along: a step may have a line just for it.
    // A refused phase move says why (behind, ahead, or not now).
    const reason = what.detail === 'phase-back' || what.detail === 'phase-skip' || what.detail === 'phase-not-now' ? what.detail : undefined;
    miss(what.kind === 'drop', what.cardId, reason);
  }, [debug, miss]);
  const logDenied = useCallback((what: LessonDenied) => setDenied((d) => [...d.slice(-49), what]), []);
  const gateRef = useRef(out?.gate ?? null);
  gateRef.current = out?.gate ?? null;
  const gateKey = out ? JSON.stringify(out.gate) : '';
  // The step's own line for the banner over the battle zone travels with the gate.
  const battleBanner = out?.banner ?? '';
  // A card whose menu opens the learner's Reserve (lesson 7's Storehouse), on
  // every step once it is in their territory. None in any other lesson.
  const searchMenus = lesson && table ? reserveSearchMenus(lesson, table.cards) : [];
  const searchMenusKey = JSON.stringify(searchMenus);
  const searchMenusRef = useRef(searchMenus);
  searchMenusRef.current = searchMenus;
  useEffect(() => {
    if (manual) return;
    const gate = gateRef.current;
    setGate({
      moves: gate?.moves ?? [],
      controls: gate?.controls ?? [],
      menus: [...(gate?.menus ?? []), ...searchMenusRef.current],
      notes: gate?.notes ?? [],
      souls: gate?.souls,
      search: gate?.search,
      phases: gate?.phases,
      battleBanner,
      // From the lesson's data, on every step: the learner's own Reserve window.
      reserveOpen: reserveOpen || undefined,
      battleButtonsWhenAsked,
      onDenied,
    });
  }, [gateKey, battleBanner, reserveOpen, battleButtonsWhenAsked, searchMenusKey, manual, setGate, onDenied]);
  useEffect(() => () => setGate(null), [setGate]);
  const setManualGate = useCallback(
    (gate: LessonGate) => setGate({ ...gate, onDenied: logDenied }),
    [setGate, logDenied],
  );

  // ---- Starting over, and leaving ----
  const leavingRef = useRef(false);
  const openLesson = useCallback((id: string) => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    // A fresh game under a fresh code; the play page remounts for it.
    void endLesson().then(() => startLesson((path) => router.replace(path), id));
  }, [endLesson, router]);
  const startOver = useCallback(() => openLesson(lessonId), [openLesson, lessonId]);
  const nextLesson = lessonAfter(LESSON_LIST, lessonId);
  const comingSoon = nextLesson ? null : plannedAfter(LESSON_LIST, PLANNED_LIST, lessonId);
  const endOnLeave = useCallback(() => {
    void endLesson();
  }, [endLesson]);

  // ---- What is on screen ----
  const complete = out?.status === 'complete';
  /** The runner's answer, when it has a line for Tim to say. */
  const liveOut = out && out.tutor && !complete && !manual ? out : null;
  /** One for each line the runner comes to, and for each refusal of the same one. */
  const liveId = liveOut
    ? `${runner.lineKey}|${liveOut.progress.stepIndex}|${liveOut.progress.bubbleIndex}|${liveOut.tutor?.text ?? ''}`
    : '';

  // ---- The line on show changes only when the table is at rest ----
  // The runner moves on the moment the table allows it, and the gate and the
  // "opponent is thinking" note go with it. What is drawn (Tim's line, his
  // mood, the ring, the ways he keeps out of) waits: the line before stays up
  // until nothing is moving, and then the new one is simply there, in its
  // place (see lineHold). `shown` is the line that has been let through; a
  // new object each time one is, so whatever is kept per line starts again.
  const [shown, setShown] = useState<{ id: string }>({ id: '' });
  /** The runner has a line that has not been let through yet. */
  const pending = liveId !== '' && shown.id !== liveId;
  //
  // While the opponent thinks, the runner has no line at all. Tim has been on
  // show since the lesson's first, and stays: `lastSaid` is what he said
  // last, and he sits there with no balloon until he has something to say
  // (the site owner, 2026-12-16: "when baboony tim disappears then reappears
  // quickly it can be jarring"). `waits` counts those waits, so the line after
  // one is said afresh, and `afterWait` marks it: he says it from his seat.
  const lastSaid = useRef<Pick<TutorBubbleProps, 'text' | 'mood' | 'hint' | 'sayKey' | 'reaction'> | null>(null);
  if (!out || complete || manual) lastSaid.current = null;
  const waits = useRef(0);
  const lastDrawn = useRef<{ out: RunnerOutput; lineKey: string; resumed: boolean; id: string; afterWait: boolean } | null>(null);
  if (!liveOut) lastDrawn.current = null;
  else if (!pending) {
    const was = lastDrawn.current;
    const afterWait = was ? was.id === shown.id && was.afterWait : lastSaid.current !== null;
    if (afterWait && !was) waits.current += 1;
    lastDrawn.current = { out: liveOut, lineKey: runner.lineKey, resumed: runner.resumed, id: shown.id, afterWait };
  }
  /** What is drawn: the runner's own line, or while that waits, the one before it (null before the first). */
  const drawn = liveOut ? lastDrawn.current : null;
  /** An earlier line is being kept on show while the table settles. */
  const holding = pending && drawn !== null;
  const drawnId = drawn ? shown.id : '';
  const status = drawn?.out.status ?? 'loading';
  const tutor = drawn?.out.tutor ?? null;

  // ---- The card Tim names, in the card preview beside the table ----
  // Each new line that names a card shows it there, as hovering it would. A
  // line that names none leaves the preview as it was, as the table does when
  // the pointer leaves a card.
  const { previewCard, setPreviewCard } = useCardPreview();

  // ---- Looking back over what Tim has said ----
  // Back on the balloon shows the line before, and Next comes forward again
  // to the line the lesson is on. It is only a look: the runner, the gate and
  // the table are left as they are. `looking.index` counts along the lines
  // already said, and one past the last of them is the lesson's own line
  // again. The look belongs to the line it started from: when the lesson
  // says something new (a move was made, the opponent acted, a move was
  // refused), it is over.
  const stepIndex = drawn?.out.progress.stepIndex ?? 0;
  const pastLines = lesson && drawn ? linesBefore(lesson, drawn.out.progress) : [];
  const [looking, setLooking] = useState<{ from: string; index: number } | null>(null);
  const look = looking && looking.from === drawnId && tutor && status !== 'stopped' ? looking : null;
  const lineIndex = Math.min(look?.index ?? pastLines.length, pastLines.length);
  /** The earlier line on show, or null when it is the lesson's own. */
  const pastLine = lineIndex < pastLines.length ? pastLines[lineIndex] : null;
  const lookAt = (index: number) => setLooking({ from: drawnId, index });
  const canLookBack = tutor !== null && status !== 'stopped' && lineIndex > 0;
  /** A new one each time a different line comes up, the lesson's or an earlier one. */
  const occasion = `${drawnId}|${pastLine ? lineIndex : ''}`;

  const previewRef = pastLine ? pastLine.preview : tutor?.preview ?? null;
  const deckCard = lesson && previewRef
    ? seatCards(lesson.seats[previewRef.seat]).find((c) => c.name === previewRef.name)
    : undefined;
  // A card in no deck (a Lost Soul token) is shown from its row on the table.
  const tableRow = !deckCard && previewRef
    ? [...Object.values(gameState.myCards), ...Object.values(gameState.opponentCards)]
      .flat()
      .find((row) => row.cardName === baseName(previewRef.name))
    : undefined;
  const previewName = deckCard?.name ?? tableRow?.cardName ?? '';
  const previewImg = deckCard?.cardImgFile ?? tableRow?.cardImgFile ?? '';
  const previewLine = previewName ? occasion : '';
  useEffect(() => {
    if (previewName) setPreviewCard({ cardName: previewName, cardImgFile: previewImg });
  }, [previewLine, previewName, previewImg, setPreviewCard]);

  // An earlier line's target is ringed again only when the line belongs to
  // the step the lesson is on: the table has moved on since older steps, and
  // what they pointed at may be somewhere else or gone. A card close up is
  // not on the table, so it comes back with its line from any step.
  const pointedAt: ResolvedTarget | null = !pastLine
    ? drawn?.out.highlight ?? null
    : (pastLine.stepIndex === stepIndex || pastLine.pointAt?.kind === 'cardPart') && table
      ? resolveLineTarget(pastLine.pointAt, table)
      : null;
  // On touch the toolbar is folded down to one button, so its Draw button is
  // not on screen to be ringed. The learner's own deck draws a card too, and
  // is always there: Tim points at that instead.
  const onScreen = (target: ResolvedTarget): ResolvedTarget =>
    isTouch && target.kind === 'control' && target.control === 'draw'
      ? { kind: 'zone', zone: 'deck', seat: learnerSeat }
      : target;
  const highlight = pointedAt && onScreen(pointedAt);
  const targetRect = useLessonTargetRect(tutor ? highlight : null, canvas, occasion);
  const [dimArea, bubbleArea] = useFollowed(canvas, measureTableArea, sameRects);
  // While the learner may move a card, Tim keeps out of the way it will go.
  const moves = openMoves(lesson, drawn?.out ?? null, table);
  // A card that may go into battle means the battle zone is open, or is
  // about to be: the turn bar is moved a moment after the line comes up.
  const battleOpen =
    (!!table && (table.battleState !== '' || table.phase === 'battle')) ||
    moves.some((move) => move.to.some((to) => to.zone === 'battle'));
  // One of the two zones on the learner's side that he sits in for a battle,
  // when the line is about the whole of it. He keeps off its cards then, not
  // off the bare table he sits on.
  const ownZone =
    battleOpen && highlight?.kind === 'zone' && highlight.seat === learnerSeat && ['territory', 'land-of-bondage'].includes(highlight.zone)
      ? highlight.zone : null;
  // The learner's own cards on the table that this line neither moves nor
  // opens the menu of. (What it rings is kept off in any case.)
  const asked = [...moves.map((move) => move.cardId), ...(drawn?.out.gate.menus ?? []).map((menu) => menu.cardId)];
  const idleCards = (table?.cards ?? [])
    .filter((c) => c.ownerSeat === learnerSeat && ['territory', 'land-of-bondage'].includes(c.zone) && c.zone !== ownZone && !asked.includes(c.id))
    .map((c) => c.id);
  const usesBar = moves.some((move) => move.to.some((to) => to.zone !== 'battle'));
  const measureClear = () =>
    measureKeepClear(canvas, table, learnerSeat, battleOpen, isTouch, moves.length > 0 ? opponentSeat : null, idleCards, usesBar);

  // ---- A card in the learner's hand, and the moment after it is let go ----
  // From the press until the table is at rest again, nothing drawn follows
  // the card about: Tim keeps his place, and a ring around several cards
  // keeps the box it had (a ring around one card goes with it).
  const pointerDown = usePointerDown();
  // He sits near the hand, sometimes in a card's way to the battle: while a
  // card is held he keeps his place and fades, so the card shows through him.
  const cardHeld = usePointerDown(true);
  cardHeldRef.current = cardHeld;
  const [settling, setSettling] = useState(false);
  useEffect(() => {
    if (pointerDown) setSettling(true);
  }, [pointerDown]);
  // The battle zone opening or closing moves the table too, and from the
  // render it happens in: the server's answer to a press on Battle comes back
  // a moment after the press has settled, before the table's watch or the
  // runner has seen anything change. Tim keeps his place from then until the
  // table is at rest, or he steps out of the zone's way for the line on show
  // and then moves again for the line it brings (the site owner, 2026-12-13:
  // "baboony jumps when you go to battle").
  const [battleSeen, setBattleSeen] = useState(battleOpen);
  if (battleSeen !== battleOpen) {
    setBattleSeen(battleOpen);
    setSettling(true);
  }
  const handling = pointerDown || settling;
  // A card let go lies where it was put a moment before the server says so,
  // and until then the line still asks for it. In a battle he keeps his seat
  // through that moment, even with the card under him: the line it brings is
  // soon enough to step off it.
  const [letGo, setLetGo] = useState(false);
  useEffect(() => {
    if (cardHeld) {
      setLetGo(true);
      return;
    }
    const timer = setTimeout(() => setLetGo(false), HOLD_MAX_MS);
    return () => clearTimeout(timer);
  }, [cardHeld]);
  // A move this line opened has been made (the card is on the table where it
  // was put), and the runner has not yet said what comes next: the line has
  // done its job, and its ring is not drawn again round the card where it
  // landed, or round the one of two that is left.
  const opened = useRef<{ shown: { id: string }; cardIds: string[] }>({ shown, cardIds: [] });
  if (opened.current.shown !== shown) opened.current = { shown, cardIds: [] };
  const openNow = moves.map((move) => move.cardId);
  for (const id of openNow) if (!opened.current.cardIds.includes(id)) opened.current.cardIds.push(id);
  const spent = moveMade(opened.current.cardIds, openNow);

  const { rest, moving } = useTableRest(canvas, () => measureTable(canvas, table, learnerSeat));
  const calm = !!out && isCalm(out.next.kind, runner.caughtUp);
  const held = useRef({ calm, liveId, pointerDown });
  held.current = { calm, liveId, pointerDown };
  /** Since when something has been waiting for the table to come to rest. */
  const waitingSince = useRef<number | null>(null);
  const awaitingRest = pending || spent || (settling && !pointerDown);
  // Before the frame is painted, so a Next on a still table shows its line in
  // that same frame. Otherwise the table is read every frame until it may.
  useLayoutEffect(() => {
    if (!awaitingRest) {
      waitingSince.current = null;
      return;
    }
    waitingSince.current ??= performance.now();
    let frame = 0;
    const check = () => {
      frame = 0;
      rest.read();
      const now = performance.now();
      const { calm: calmNow, liveId: id, pointerDown: down } = held.current;
      if (mayShowLine({ waitedMs: now - (waitingSince.current ?? now), stillMs: rest.stillMs(now), calm: calmNow })) {
        waitingSince.current = null;
        setShown({ id });
        if (!down) setSettling(false);
        return;
      }
      frame = requestAnimationFrame(check);
    };
    check();
    return () => cancelAnimationFrame(frame);
  }, [awaitingRest, shown, rest]);
  // With no line to say there is nothing to hold: the balloon goes at once,
  // and the next line waits for the table like any other.
  useLayoutEffect(() => {
    if (liveId === '' && shown.id !== '') setShown({ id: '' });
  }, [liveId, shown]);
  // An opponent's line is given its reading time from when it came on screen.
  const lineSeen = runner.lineSeen;
  const seenText = !pending && tutor ? tutor.text : '';
  useEffect(() => {
    if (seenText) lineSeen(seenText);
  }, [seenText, shown, lineSeen]);

  // The ways are worked out from where the card rests: once it has been
  // picked up the last answer stands.
  const restingWays = useRef<Rect[][][]>([]);
  const measureWay = () => {
    if (!handling) restingWays.current = measureWays(canvas, moves, learnerSeat);
    return restingWays.current;
  };
  const keepClear = useFollowed(canvas, measureClear, sameRects);
  const idleRects = useFollowed(
    canvas,
    () => (canvas ? idleCards.map((id) => toRect(canvas.getCardRect(id))).filter((r): r is Rect => r !== null) : []),
    sameRects,
  );
  const ways = useFollowed(canvas, measureWay, sameWays);
  const severalCards = highlight?.kind === 'cards' && highlight.cardIds.length > 1;
  const restingRing = useRef<{ occasion: string; rect: Rect | null }>({ occasion, rect: targetRect });
  if (!(severalCards && handling) || restingRing.current.occasion !== occasion) restingRing.current = { occasion, rect: targetRect };
  const ringRect = spent ? null : restingRing.current.rect;
  // While the soul chooser is open there is nothing else for the learner to
  // press, so it is all that is kept clear: on a small screen it leaves Tim
  // room only over the hand.
  const [soulChooser] = useFollowed(
    canvas,
    () => (typeof document !== 'undefined' ? [domRect('[data-soul-chooser]')].filter((r): r is Rect => r !== null) : []),
    sameRects,
  );
  // On touch it comes with a shield over the whole table (a missed tap must
  // not reach the board), and on a phone it fills most of the screen. The
  // bubble goes above the shield and into the strip the chooser leaves.
  const chooserSheet = isTouch ? soulChooser : undefined;
  // A window over the table the learner works in (the soul chooser, a
  // priority prompt, a search of a deck), on every input: Tim keeps out of it
  // and sits above it, and a card he rings inside it is ringed above it.
  const [windowRect] = useFollowed(
    canvas,
    () => (typeof document !== 'undefined'
      ? ['[data-soul-chooser]', '[data-lesson-window]', '[data-blocking-prompt]']
          .map((selector) => domRect(selector))
          .filter((r): r is Rect => r !== null)
          .slice(0, 1)
      : []),
    sameRects,
  );
  const windowRing = highlight?.kind === 'windowCard';
  // On a phone a search window fills the screen, so there is no room beside
  // it: Tim keeps off the cards in it and its Play button instead, and may
  // stand over its title. In a lesson that opens the learner's Reserve he
  // keeps off the hint under the title too ("Tap to select · Long-press a card
  // for actions"): no line of his says how a card comes out of a window on a
  // phone.
  const windowParts = useFollowed(
    canvas,
    () => (isTouch && typeof document !== 'undefined'
      ? domRects(`[data-lesson-window] [data-lesson-card], [data-lesson-window] [data-lesson-target="search-place"]${reserveOpen ? ', [data-lesson-window] [data-lesson-hint]' : ''}`)
      : []),
    sameRects,
  );
  const windowAvoid = windowParts.length > 0 ? windowParts : windowRect ? [windowRect] : [];

  // "Leave the lesson?" is the table's own dialog. On a phone the turn bar it
  // lives in sits under everything else on the table, so Tim steps aside
  // rather than talk over the question.
  const leaveAsked = useFollowed(
    canvas,
    () => typeof document !== 'undefined' && document.querySelector('[data-lesson-leave-confirm]') !== null,
    Object.is,
  );
  // A card's Move to... menu in a window, in a lesson that opens the learner's
  // Reserve. On a phone it opens at the top of the screen, under the window's
  // title where Tim stands, and its first item (Hand: how a card is taken out
  // of the Reserve) would be under him. He steps aside until the menu closes.
  const windowMenuOpen = useFollowed(
    canvas,
    () => isTouch && reserveOpen && typeof document !== 'undefined' && document.querySelector('[data-lesson-window]') !== null &&
      document.querySelector('[data-modal-keep-open="true"]:not([data-lesson-bubble])') !== null,
    Object.is,
  );

  // ---- The opponent is thinking ----
  // Shown for as long as the runner is waiting on the scripted opponent, so
  // the table never looks frozen. Nothing is measured while it is not showing.
  const showTutor = tutor !== null && !leaveAsked && !windowMenuOpen;
  /** He has nothing to say just now, and sits where he is. */
  const quiet = tutor === null && lastSaid.current !== null;
  const showTim = showTutor || (quiet && !leaveAsked && !windowMenuOpen);
  const thinking = !manual && !leaveAsked && (out?.thinking ?? false);
  const [opponentHalf, opponentHand, handCountGap, ...opponentCards] = useFollowed(
    canvas,
    () => (thinking ? measureOpponentSide(canvas, table, opponentSeat, bubbleArea ?? null) : []),
    sameRects,
  );
  const tableKeepOff = useFollowed(
    canvas,
    () => (thinking ? measureThinkingKeepOff(canvas, learnerSeat, isTouch) : []),
    sameRects,
  );
  const bubbleRect = useBubbleRect(thinking && showTim);
  const thinkingKeepOff = [...tableKeepOff, ...(bubbleRect ? [bubbleRect] : []), ...(showTutor && ringRect ? [ringRect] : [])];

  // ---- Stuck: a hint after a while with nothing done ----
  // On the learner's move, once his line is all on show, a clock runs. Ten
  // seconds (twenty on a choice) with nothing done and Tim says what to do, and rings everything
  // the step would take, never only the right one (Tim, lesson 6). A press on
  // the table, a table still moving, a look back or a new line stops the
  // clock, and it starts again from nothing.
  const liveDoStep = lesson && drawn ? stepAt(lesson, drawn.out.progress) : undefined;
  const stuckStep = status === 'do' && liveDoStep?.kind === 'do' ? liveDoStep : null;
  // Each visit to a step is its own: back at a step after a rewind, the clock starts afresh.
  const visit = useRef({ stepIndex: -1, count: 0 });
  if (visit.current.stepIndex !== stepIndex) visit.current = { stepIndex, count: visit.current.count + 1 };
  const visitKey = String(visit.current.count);
  /** The balloon's line, as it counts lines: a refusal is a new one even in the same words. */
  const ownLine = `${drawn?.lineKey ?? ''}\n${tutor?.text ?? ''}`;
  const [saidLine, setSaidLine] = useState('');
  const armed =
    !!stuckStep && showTutor && !pastLine && !holding && !spent && !handling && !moving && !cardHeld && !manual &&
    saidLine === ownLine;
  // Longer on a choice, which is thought over. Reading another card in the
  // preview is not being stuck: it starts the clock again.
  const delay = drawn && table ? stuckDelay(drawn.out.gate, table) : STUCK_HINT_MS;
  const reading = previewCard ? `${previewCard.cardName}\n${previewCard.cardImgFile}` : '';
  const hinted = useStuckHint(visitKey, armed, delay, reading);
  // The hint is said in place of the line that was up when it came. Its
  // rings stay for the rest of the step, through any refusal after it.
  const hintFor = useRef<{ visit: string; line: string } | null>(null);
  if (hinted && hintFor.current?.visit !== visitKey) hintFor.current = { visit: visitKey, line: ownLine };
  const hintText = hinted && stuckStep && !pastLine && hintFor.current?.line === ownLine ? hintLine(stuckStep) : null;
  const hintTargetList =
    hinted && drawn && table && !pastLine && !spent ? hintTargets(drawn.out.gate, table, !!windowRect).map(onScreen) : [];
  const hintRings = useLessonTargetRects(hintTargetList, canvas);
  // On a phone the board may be panned away from what he rings: brought back once.
  const panned = useRef('');
  useEffect(() => {
    if (!isTouch || !canvas || hintRings.length === 0 || panned.current === visitKey) return;
    panned.current = visitKey;
    if (hintRings.some((r) => !isOnScreen(r))) canvas.showWholeBoard();
  }, [isTouch, canvas, hintRings, visitKey]);
  // Fanned hand cards overlap: one ring round them, not crossing boxes (Tim,
  // 12/03). One ring round several choices still picks none of them.
  const rings = hintRings.length > 0 ? mergeOverlapping(hintRings) : ringRect ? [ringRect] : [];
  const ringsInWindow = hintRings.length > 0 ? hintTargetList.every((t) => t.kind === 'windowCard') : windowRing;
  const { target: bubbleTarget, avoid: ringsToAvoid } = ringTarget(rings);
  const [battleRoom] = useFollowed(canvas, () => (battleOpen ? measureBattleRoom(canvas, learnerSeat) : []), sameRects);
  // A tapped card waits to be put somewhere: the bar of places is up, and the
  // table draws the card lifted, under the bar.
  const cardTapped = useFollowed(
    canvas,
    () => isTouch && typeof document !== 'undefined' && document.querySelector(PLACES_BAR) !== null,
    Object.is,
  );

  // ---- A card close up ----
  // The card has a place of its own in the middle of the table and Tim has
  // the seat beside it, whatever is under them: the table is out of reach
  // until the line has passed. On a phone the card is as tall as the screen.
  const closeUp = tutor && highlight?.kind === 'cardPart' ? highlight : null;
  const closeUpCard = lesson && closeUp
    ? seatCards(lesson.seats[closeUp.card.seat]).find((c) => c.name === closeUp.card.name)
    : undefined;
  const compact = typeof window !== 'undefined' && isCompactViewport(window.innerWidth, window.innerHeight);
  const closeUpSpot = closeUpCard && dimArea && bubbleArea ? layOutCloseUp(compact ? dimArea : bubbleArea, compact) : null;

  if (!lesson) return null;
  const completeStep = lesson.steps.find((s) => s.kind === 'complete');
  // Tim shakes his head at a refused move, and hops at the first line after
  // the learner has done what a step asked (but not when that line is only
  // being said again after a reload, is a sad one, or says the same words as
  // the step just done: see cheersAt).
  const justDid = !!drawn && !drawn.resumed && cheersAt(lesson, drawn.out.progress);
  const reaction = drawn && drawn.lineKey !== 'line' ? 'oops' : justDid && status !== 'stopped' ? 'cheer' : undefined;
  // An opponent's line that stops for the learner shows Next once their cards
  // have landed. Until then the balloon keeps the button's room.
  const liveStep = drawn ? stepAt(lesson, drawn.out.progress) : undefined;
  const nextComing = status === 'opponent' && liveStep?.kind === 'opponent' && !!liveStep.waitForNext && !!liveStep.bubble;
  // The line on show is about to give way to the next (the table is coming
  // to rest): there is nothing to press on it any more.
  const passing = holding || spent;
  // No Next on an opponent's line: the lesson moves on by itself (their cards
  // are still landing, or the line is being left up to be read).
  const waiting = passing || quiet || (status === 'opponent' && !pastLine && !!tutor && !tutor.showNext);
  if (tutor) {
    const lineKey = `${drawn?.lineKey}|${waits.current}`;
    lastSaid.current = {
      text: pastLine ? pastLine.text : hintText ?? tutor.text,
      mood: pastLine ? pastLine.mood : hintText ? 'question' : tutor.mood,
      // How to open a card's menu, under the line that asks for it. Not
      // on a look back: that step's menu is no longer open.
      hint: pastLine ? null : tutor.hint,
      // A refused attempt says its line afresh, even the same line as last
      // time. So does the hint, said in place of the line that was up.
      sayKey: pastLine ? `back-${lineIndex}` : hintText ? `${lineKey}|hint` : lineKey,
      reaction: pastLine || hintText ? undefined : reaction,
    };
  }

  // A lesson that begins mid-game puts its board out before the first line
  // (see startMove): the table is covered until Tim has something to say.
  const settingUp = !!lesson.start && !manual && !drawn && ((out?.progress ?? resumeFrom)?.stepIndex ?? 0) === 0;

  return (
    <>
      {settingUp && (
        <div
          data-testid="lesson-setting-up"
          role="status"
          className="absolute inset-0 z-40 flex items-center justify-center"
          style={{ background: 'rgb(var(--gf-deep-rgb))', color: 'var(--gf-text)' }}
        >
          Setting up the table…
        </div>
      )}
      {/* The chooser's sheet already dims the table and stands alone on it. A
          card ringed inside a window is ringed above it, dimming only the window. */}
      {showTutor && (!chooserSheet || ringsInWindow) && (
        <LessonHighlight
          rects={rings}
          // The table stays bright while it is the learner's move: what they
          // choose from must not be dimmed (Tim, lesson 6). So does a line
          // that only shows them the cards they drew (Bubble.dim).
          dim={status !== 'do' && tutor?.dim !== false && lesson.dim !== false}
          bounds={ringsInWindow && windowRect ? windowRect : dimArea ?? null}
          zIndex={ringsInWindow ? TUTOR_BUBBLE_Z + 90 : undefined}
        />
      )}
      {showTutor && closeUp && closeUpCard && closeUpSpot && (
        <CardCloseUp
          src={closeUpCard.cardImgFile}
          name={closeUpCard.name}
          part={closeUp.part}
          card={closeUpSpot.card}
          dim={dimArea}
          shield={bubbleArea}
          zIndex={windowRect ? TUTOR_BUBBLE_Z + 90 : undefined}
        />
      )}
      {thinking && (
        <OpponentThinking
          bounds={opponentHalf ?? null}
          slots={handCountGap ? [handCountGap] : []}
          hand={opponentHand ?? null}
          keepOff={thinkingKeepOff}
          cards={opponentCards}
        />
      )}
      {showTim && lastSaid.current && (
        <TutorBubble
          {...lastSaid.current}
          quiet={quiet}
          keepSeat={!closeUpSpot && drawn?.afterWait}
          // An earlier line, or the lesson's own after a look back: not typed out again.
          said={look !== null}
          onSaid={pastLine || quiet ? undefined : () => setSaidLine(ownLine)}
          targetRect={closeUpSpot ? closeUpSpot.card : bubbleTarget}
          avoidRects={closeUpSpot ? [] : soulChooser ? [soulChooser] : [...keepClear, ...windowAvoid, ...ringsToAvoid]}
          idleRects={soulChooser || closeUpSpot ? undefined : idleRects}
          ways={soulChooser || closeUpSpot ? undefined : ways}
          bounds={closeUpSpot ? closeUpSpot.seat : bubbleArea ?? null}
          maxWidth={closeUpSpot?.seat.width}
          // Back reaches a card close up from a battle too: he sits beside the card then.
          battleOpen={battleOpen && !closeUpSpot}
          battleRoom={battleRoom}
          sitsOnTarget={cardTapped || ownZone !== null}
          zIndex={chooserSheet || windowRect ? TUTOR_BUBBLE_Z + 100 : undefined}
          margin={closeUpSpot ? 0 : soulChooser || windowParts.length > 0 ? 2 : undefined}
          clearance={soulChooser || windowParts.length > 0 ? 0 : undefined}
          onNext={
            passing ? undefined
              : pastLine ? () => lookAt(lineIndex + 1)
              : status === 'stopped' ? startOver
              : tutor?.showNext ? runner.next
              : undefined
          }
          nextLabel={status === 'stopped' ? 'Restart' : undefined}
          nextComing={nextComing}
          waiting={waiting}
          // Nor does he chase a table that is still moving: when it has
          // come to rest he steps clear of whatever landed under him, once.
          frozen={handling || passing || moving || (battleOpen && letGo)}
          faded={cardHeld}
          onBack={canLookBack && !passing ? () => lookAt(lineIndex - 1) : undefined}
        />
      )}
      {complete && completeStep?.kind === 'complete' && (
        <LessonComplete
          lessonId={lesson.id}
          line={completeStep.bubble.text}
          learned={completeStep.learned}
          note={completeStep.note}
          onPlayAgain={startOver}
          onLeave={endOnLeave}
          nextLesson={nextLesson}
          comingSoon={comingSoon}
          offerFullGame={readyForFullGame(LESSON_LIST, lesson.id)}
          onNextLesson={nextLesson ? () => openLesson(nextLesson.id) : undefined}
        />
      )}
      {debug && (
        <LessonDebugPanel
          lessonId={lessonId}
          // Only steps the lesson can stop on: no branch or rewind, and no step of a route not taken.
          stepIds={lesson.steps.filter((s) => s.kind !== 'branch' && s.kind !== 'rewind' && stepApplies(s, out?.progress.routes ?? {})).map((s) => s.id)}
          table={table}
          out={out}
          canvas={canvas}
          actions={actions}
          endLesson={endLesson}
          denied={denied}
          clearDenied={clearDenied}
          manual={manual}
          setManual={setManual}
          setManualGate={setManualGate}
          fastForwardTo={runner.fastForwardTo}
          hooksOnly={debugMode === 'hooks'}
        />
      )}
    </>
  );
}
