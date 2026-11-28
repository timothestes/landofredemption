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
import LessonComplete from '@/app/learn/components/LessonComplete';
import LessonHighlight, { useFollowed, useLessonTargetRect } from '@/app/learn/components/LessonHighlight';
import OpponentThinking from '@/app/learn/components/OpponentThinking';
import TutorBubble, { TUTOR_BUBBLE_Z } from '@/app/learn/components/TutorBubble';
import { preloadBaboonyTim } from '@/app/learn/components/baboonyTimFrames';
import { dragLane, type Rect } from '@/app/learn/components/tutorBubblePlacement';
import { measureLessonTarget } from '@/app/learn/components/LessonHighlight';
import type { Lesson } from '@/app/learn/lessons/types';
import { linesBefore, resolveLineTarget } from '@/app/learn/runner/lessonLines';
import { findCard, type LessonProgress, type ResolvedTarget, type RunnerOutput } from '@/app/learn/runner/lessonRunner';
import {
  readSavedPosition,
  resumeProgress,
  samePosition,
  toSavedPosition,
  writeSavedPosition,
  type SavedPosition,
} from '@/app/learn/runner/lessonResume';
import { useLessonRunner } from '@/app/learn/runner/useLessonRunner';
import { lessonAfter } from '@/app/learn/lessonList';
import { LESSON_LIST } from '@/app/learn/lessons/registry';
import { startLesson } from '@/app/learn/startLesson';
import type { LessonCanvasHandle } from './lessonCanvasHandle';
import type { LessonDenied, LessonGate, LessonSeat } from './lessonGate';
import { getLesson } from './lessonHost';
import { readLessonTable, type LessonTableSnapshot } from './lessonTable';
import { LessonDebugPanel, useLessonDebugFlag } from './LessonDebugPanel';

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
  /** Writes the note on a card (at most 40 characters); '' clears it. */
  setNote: (cardId: string | bigint, text: string) => Promise<void>;
  /** Attaches a weapon to a warrior of the same seat (acts as their owner):
   *  the weapon joins him where he is and goes where he goes. */
  attachCard: (weaponId: string | bigint, warriorId: string | bigint) => Promise<void>;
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

const sameRects = (a: Rect[], b: Rect[]) =>
  a.length === b.length &&
  a.every((r, i) =>
    Math.abs(r.left - b[i].left) < 0.5 && Math.abs(r.top - b[i].top) < 0.5 &&
    Math.abs(r.width - b[i].width) < 0.5 && Math.abs(r.height - b[i].height) < 0.5);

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
 */
function measureKeepClear(
  canvas: LessonCanvasHandle | null,
  table: LessonTableSnapshot | null,
  battleOpen: boolean,
  isTouch: boolean,
  spareHandOf: LessonSeat | null,
): Rect[] {
  if (typeof document === 'undefined') return [];
  const rects: Array<Rect | null> = [
    ...([0, 1] as const).flatMap((seat) =>
      KEPT_ZONES.filter((zone) => !(zone === 'hand' && seat === spareHandOf))
        .map((zone) => toRect(canvas?.getZoneRect(zone, seat) ?? null))),
    battleOpen ? toRect(canvas?.getZoneRect('battle', 0) ?? null) : null,
    ...(table?.cards ?? [])
      .filter((c) => OPEN_ZONES.includes(c.zone))
      .map((c) => toRect(canvas?.getCardRect(c.id) ?? null)),
  ];
  if (isTouch) {
    // The camera buttons, and the bar of places an armed card may go.
    rects.push(domRect('[data-testid="touch-controls"]'), domRect('[data-testid="destination-rail"]'));
  }
  return rects.filter((r): r is Rect => r !== null);
}

/** A card the learner may move, and the zones it may be dropped on. */
interface OpenMove {
  cardId: string;
  to: Array<{ zone: string; seat: LessonSeat }>;
}

/**
 * The moves open to the learner: what the gate allows right now. A `do` step
 * says its line a moment before its gate opens (the turn bar is moved first),
 * so there the step's own moves count from the first word, and the bubble
 * does not take one place for the line and another when the gate opens.
 */
function openMoves(lesson: Lesson | null, out: RunnerOutput | null, table: LessonTableSnapshot | null): OpenMove[] {
  if (!lesson || !out || !table) return [];
  if (out.gate.moves.length > 0) return out.gate.moves;
  const step = lesson.steps[out.progress.stepIndex];
  if (out.status !== 'do' || step?.kind !== 'do') return [];
  return (step.allow.moves ?? []).flatMap((move) => {
    const card = findCard(table, move.card);
    return card && card.zone === move.from.zone && card.ownerSeat === move.from.seat
      ? [{ cardId: card.id, to: [move.to] }]
      : [];
  });
}

/**
 * What the bubble keeps out of while a card may be moved, when there is
 * anywhere else for it to be: the way each of those cards will be dragged
 * (see dragLane), so the learner never has to drag a card through Tim.
 */
function measureLanes(canvas: LessonCanvasHandle | null, moves: OpenMove[], learnerSeat: LessonSeat): Rect[] {
  if (!canvas || typeof document === 'undefined') return [];
  return moves.flatMap((move) => {
    const card = toRect(canvas.getCardRect(move.cardId));
    return move.to.flatMap((to) => {
      const zone = toRect(canvas.getZoneRect(to.zone, to.seat));
      // A card goes into its own side's half of the battle zone, and the
      // table shows every player their own half on the right.
      const place = zone && to.zone === 'battle'
        ? { ...zone, left: to.seat === learnerSeat ? zone.left + zone.width / 2 : zone.left, width: zone.width / 2 }
        : zone;
      return dragLane(card, place);
    });
  });
}

/** True while a mouse button or a finger is down anywhere on the page: a card may be being dragged. */
function usePointerDown(): boolean {
  const [down, setDown] = useState(false);
  useEffect(() => {
    const press = () => setDown(true);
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
  }, []);
  return down;
}

/** Nothing the bubble's place depends on has moved for this long: the table is still. */
const STILL_MS = 160;
/** Something on the table never stops moving: the bubble comes up after this long anyway. */
const STILL_GIVE_UP_MS = 1500;

/**
 * True once the table has stopped moving under the bubble. While `active`
 * and not yet still, `measure` is read every frame: it gives every rect the
 * bubble's place depends on, or null while the canvas cannot say yet (it has
 * not been laid out). The few-times-a-second reading the rest of this layer
 * uses would miss a card that is still gliding to its place. Once still it
 * stays still until `active` goes false, and nothing more is read.
 */
function useTableStill(active: boolean, measure: () => Rect[] | null): boolean {
  const measureRef = useRef(measure);
  measureRef.current = measure;
  const [still, setStill] = useState(false);
  useEffect(() => {
    if (!active) {
      setStill(false);
      return;
    }
    let frame = 0;
    let seen: { rects: Rect[]; since: number; first: number } | null = null;
    const tick = () => {
      const now = performance.now();
      const rects = measureRef.current();
      if (!rects) seen = null;
      else if (!seen) seen = { rects, since: now, first: now };
      else if (!sameRects(seen.rects, rects)) seen = { rects, since: now, first: seen.first };
      if (seen && (now - seen.since >= STILL_MS || now - seen.first >= STILL_GIVE_UP_MS)) {
        setStill(true);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active]);
  return active && still;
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
 * is on screen. The bubble arrives in the middle of the opponent's thinking
 * (just after their first move) and changes place from line to line, and the
 * note has to be out from under it the whole time, so the few-times-a-second
 * reading the rest of this layer uses is too slow here.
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
  const lesson = useMemo(() => getLesson(lessonId), [lessonId]);
  const learnerSeat: LessonSeat = lesson?.learnerSeat ?? 0;
  const opponentSeat: LessonSeat = learnerSeat === 0 ? 1 : 0;

  // ---- The learner's place, kept across a reload ----
  // Read once, when the layer mounts: a place saved for this very game (and
  // this very script) is where the runner starts. From then on every change
  // of place is saved.
  const [resumeFrom] = useState(() =>
    lesson ? resumeProgress(lesson, { code: gameCode, gameId }, readSavedPosition(lesson.id)) : null,
  );
  const lastSavedRef = useRef<SavedPosition | null>(null);
  const savePlace = useCallback((progress: LessonProgress) => {
    if (!lesson) return;
    const position = toSavedPosition(lesson, { code: gameCode, gameId }, progress, Date.now());
    if (lastSavedRef.current && samePosition(lastSavedRef.current, position)) return;
    lastSavedRef.current = position;
    writeSavedPosition(position);
  }, [lesson, gameCode, gameId]);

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

  const table = readLessonTable(gameState, canvas?.getBattleCardRelWidth() ?? 0);
  const runner = useLessonRunner(lesson, table, actions, manual || !framesReady, {
    resumeFrom,
    onProgress: savePlace,
  });
  const { out, miss } = runner;

  // ---- The gate follows the runner ----
  const onDenied = useCallback((what: LessonDenied) => {
    if (debug) setDenied((d) => [...d.slice(-49), what]);
    // The card that was tried goes along: a step may have a line just for it.
    miss(what.kind === 'drop', what.cardId);
  }, [debug, miss]);
  const logDenied = useCallback((what: LessonDenied) => setDenied((d) => [...d.slice(-49), what]), []);
  const gateRef = useRef(out?.gate ?? null);
  gateRef.current = out?.gate ?? null;
  const gateKey = out ? JSON.stringify(out.gate) : '';
  // The step's own line for the banner over the battle zone travels with the gate.
  const battleBanner = out?.banner ?? '';
  useEffect(() => {
    if (manual) return;
    const gate = gateRef.current;
    setGate({ moves: gate?.moves ?? [], controls: gate?.controls ?? [], battleBanner, onDenied });
  }, [gateKey, battleBanner, manual, setGate, onDenied]);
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
  const endOnLeave = useCallback(() => {
    void endLesson();
  }, [endLesson]);

  // ---- What is on screen ----
  const status = out?.status ?? 'loading';
  const complete = status === 'complete';
  const tutor = !complete && !manual ? out?.tutor ?? null : null;

  // ---- The card Tim names, in the card preview beside the table ----
  // Each new line that names a card shows it there, as hovering it would. A
  // line that names none leaves the preview as it was, as the table does when
  // the pointer leaves a card.
  const { setPreviewCard } = useCardPreview();

  // ---- Looking back over what Tim has said ----
  // Back on the balloon shows the line before, and Next comes forward again
  // to the line the lesson is on. It is only a look: the runner, the gate and
  // the table are left as they are. `looking.index` counts along the lines
  // already said, and one past the last of them is the lesson's own line
  // again. The look belongs to the line it started from: when the lesson
  // says something new (a move was made, the opponent acted, a move was
  // refused), it is over.
  const stepIndex = out?.progress.stepIndex ?? 0;
  const bubbleIndex = out?.progress.bubbleIndex ?? 0;
  const pastLines = lesson && out ? linesBefore(lesson, out.progress) : [];
  const liveLine = `${runner.lineKey}|${stepIndex}|${bubbleIndex}|${tutor?.text ?? ''}`;
  const [looking, setLooking] = useState<{ from: string; index: number } | null>(null);
  const look = looking && looking.from === liveLine && tutor && status !== 'stopped' ? looking : null;
  const lineIndex = Math.min(look?.index ?? pastLines.length, pastLines.length);
  /** The earlier line on show, or null when it is the lesson's own. */
  const pastLine = lineIndex < pastLines.length ? pastLines[lineIndex] : null;
  const lookAt = (index: number) => setLooking({ from: liveLine, index });
  const canLookBack = tutor !== null && status !== 'stopped' && lineIndex > 0;
  /** A new one each time a different line comes up, the lesson's or an earlier one. */
  const occasion = `${liveLine}|${pastLine ? lineIndex : ''}`;

  const previewRef = pastLine ? pastLine.preview : tutor?.preview ?? null;
  const previewCard = lesson && previewRef
    ? lesson.seats[previewRef.seat].deck.find((c) => c.name === previewRef.name)
    : undefined;
  const previewLine = previewCard ? occasion : '';
  useEffect(() => {
    if (previewCard) setPreviewCard({ cardName: previewCard.name, cardImgFile: previewCard.cardImgFile });
  }, [previewLine, previewCard, setPreviewCard]);

  // An earlier line's target is ringed again only when the line belongs to
  // the step the lesson is on: the table has moved on since older steps, and
  // what they pointed at may be somewhere else or gone.
  const pointedAt: ResolvedTarget | null = !pastLine
    ? out?.highlight ?? null
    : pastLine.stepIndex === stepIndex && table
      ? resolveLineTarget(pastLine.pointAt, table)
      : null;
  // On touch the toolbar is folded down to one button, so its Draw button is
  // not on screen to be ringed. The learner's own deck draws a card too, and
  // is always there: Tim points at that instead.
  const highlight: typeof pointedAt =
    isTouch && pointedAt?.kind === 'control' && pointedAt.control === 'draw'
      ? { kind: 'zone', zone: 'deck', seat: learnerSeat }
      : pointedAt;
  const targetRect = useLessonTargetRect(tutor ? highlight : null, canvas, occasion);
  const [dimArea, bubbleArea] = useFollowed(canvas, measureTableArea, sameRects);
  const battleOpen = !!table && (table.battleState !== '' || table.phase === 'battle');
  // While the learner may move a card, Tim keeps out of the way it will go.
  const moves = openMoves(lesson, tutor ? out : null, table);
  const measureClear = () => measureKeepClear(canvas, table, battleOpen, isTouch, moves.length > 0 ? opponentSeat : null);
  // The way is worked out from where the card rests: once it has been picked
  // up (a pointer is down) the last answer stands, and Tim does not move.
  const pointerDown = usePointerDown();
  const restingLanes = useRef<Rect[]>([]);
  const measureWay = () => {
    if (!pointerDown) restingLanes.current = measureLanes(canvas, moves, learnerSeat);
    return restingLanes.current;
  };
  const keepClear = useFollowed(canvas, measureClear, sameRects);
  const lanes = useFollowed(canvas, measureWay, sameRects);
  // On touch the soul chooser comes with a shield over the whole table (a
  // missed tap must not reach the board), and on a phone it fills most of the
  // screen. The bubble goes above the shield and into the strip the chooser
  // leaves. The hand is under the shield then, so it need not be kept clear.
  const [chooserSheet] = useFollowed(
    canvas,
    () => (isTouch && typeof document !== 'undefined' ? [domRect('[data-soul-chooser]')].filter((r): r is Rect => r !== null) : []),
    sameRects,
  );

  // "Leave the lesson?" is the table's own dialog. On a phone the turn bar it
  // lives in sits under everything else on the table, so Tim steps aside
  // rather than talk over the question.
  const leaveAsked = useFollowed(
    canvas,
    () => typeof document !== 'undefined' && document.querySelector('[data-lesson-leave-confirm]') !== null,
    Object.is,
  );

  // ---- The opponent is thinking ----
  // Shown for as long as the runner is waiting on the scripted opponent, so
  // the table never looks frozen. Nothing is measured while it is not showing.
  const showTutor = tutor !== null && !leaveAsked;
  // Tim is never seen arriving: his bubble stays out of sight until the canvas
  // has been laid out and nothing its place depends on is still moving (the
  // deal, a card the opponent has just played), and then it is simply there.
  const tableStill = useTableStill(showTutor, () => {
    if (!canvas?.getZoneRect('hand', learnerSeat)) return null;
    const sheet = isTouch ? domRect('[data-soul-chooser]') : null;
    return [
      ...measureTableArea(),
      // A target that cannot be measured yet still has its place in the list.
      measureLessonTarget(highlight, canvas) ?? { left: 0, top: 0, width: 0, height: 0 },
      ...(sheet ? [sheet] : [...measureClear(), ...measureWay()]),
    ];
  });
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
  const bubbleRect = useBubbleRect(thinking && showTutor);
  const thinkingKeepOff = [...tableKeepOff, ...(bubbleRect ? [bubbleRect] : []), ...(showTutor && targetRect ? [targetRect] : [])];

  if (!lesson) return null;
  const completeStep = lesson.steps.find((s) => s.kind === 'complete');
  // Tim shakes his head at a refused move, and hops at the first line after
  // the learner has done what a step asked (but not when that line is only
  // being said again after a reload).
  const justDid =
    !runner.resumed &&
    lesson.steps[(out?.progress.stepIndex ?? 0) - 1]?.kind === 'do' && out?.progress.bubbleIndex === 0;
  const reaction = runner.lineKey !== 'line' ? 'oops' : justDid && status !== 'stopped' ? 'cheer' : undefined;
  // An opponent's line that stops for the learner shows Next once their cards
  // have landed. Until then the balloon keeps the button's room.
  const liveStep = lesson.steps[stepIndex];
  const nextComing = status === 'opponent' && liveStep?.kind === 'opponent' && !!liveStep.waitForNext && !!liveStep.bubble;
  // No Next on an opponent's line: the lesson moves on by itself (their cards
  // are still landing, or the line is being left up to be read).
  const waiting = status === 'opponent' && !pastLine && !!tutor && !tutor.showNext;

  return (
    <>
      {/* The chooser's sheet already dims the table and stands alone on it. */}
      {showTutor && !chooserSheet && <LessonHighlight rect={targetRect} bounds={dimArea ?? null} />}
      {/* The note is up before Tim's bubble, and steps out from under it as it appears. */}
      {thinking && (
        <OpponentThinking
          bounds={opponentHalf ?? null}
          slots={handCountGap ? [handCountGap] : []}
          hand={opponentHand ?? null}
          keepOff={thinkingKeepOff}
          cards={opponentCards}
        />
      )}
      {showTutor && tutor && (
        <TutorBubble
          text={pastLine ? pastLine.text : tutor.text}
          mood={pastLine ? pastLine.mood : tutor.mood}
          // A refused attempt says its line afresh, even the same line as last time.
          sayKey={pastLine ? `back-${lineIndex}` : runner.lineKey}
          // An earlier line, or the lesson's own after a look back: not typed out again.
          said={look !== null}
          settled={tableStill}
          reaction={pastLine ? undefined : reaction}
          targetRect={targetRect}
          avoidRects={chooserSheet ? [chooserSheet] : keepClear}
          laneRects={chooserSheet ? undefined : lanes}
          bounds={bubbleArea ?? null}
          zIndex={chooserSheet ? TUTOR_BUBBLE_Z + 100 : undefined}
          margin={chooserSheet ? 2 : undefined}
          clearance={chooserSheet ? 0 : undefined}
          onNext={
            pastLine ? () => lookAt(lineIndex + 1)
              : status === 'stopped' ? startOver
              : tutor.showNext ? runner.next
              : undefined
          }
          nextLabel={status === 'stopped' ? 'Restart' : undefined}
          nextComing={nextComing}
          waiting={waiting}
          frozen={pointerDown}
          onBack={canLookBack ? () => lookAt(lineIndex - 1) : undefined}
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
          onNextLesson={nextLesson ? () => openLesson(nextLesson.id) : undefined}
        />
      )}
      {debug && (
        <LessonDebugPanel
          lessonId={lessonId}
          stepIds={lesson.steps.map((s) => s.id)}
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
