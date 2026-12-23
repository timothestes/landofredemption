'use client';

// React glue for the lesson runner. It keeps the learner's progress, asks the
// pure runner what should happen each time the table changes, and carries out
// what the runner asks for through the opponent driver. It holds no wording
// and no rules: those are in the lesson data and the runner.
//
// The one thing it adds is time. The runner answers at once; the opponent
// needs a moment to "think" before each move, and a person needs a moment to
// read what Tim said about it before he says the next thing. How long each
// of those is lives in opponentPacing.ts.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Lesson, TableSnapshot } from '../lessons/types';
import {
  failLesson,
  finishOpponentStep,
  nextBubble,
  noteMiss,
  runLesson,
  startProgress,
  type LessonProgress,
  type MissReason,
  type RunnerOutput,
} from './lessonRunner';
import { acrossTheTable, freeBattleSlot } from './battleSlots';
import { runOpponentAction, runRepairs, type LessonReducers } from './opponentDriver';
import { lingerMs, thinkingPauseMs } from './opponentPacing';
import { stepAt } from './stepOrder';
import type { Tidier } from './territoryTidy';

export { readingTimeMs } from './opponentPacing';

/** A changed table is read after this long, so every row of one server
 *  transaction has reached React before the runner looks. */
const SETTLE_MS = 40;
/** After a scripted call the table is given this long to show its result. */
const AFTER_CALL_MS = 120;
/** The most a slow trip to the game server may take off a "thinking" pause. */
const MAX_TRIP_ALLOWANCE_MS = 250;
/** An opponent's line that never comes on screen is waited for this long, then timed from when it was decided. */
const LINE_SEEN_WAIT_MS = 2000;

export interface LessonRunnerOptions {
  /**
   * Where to pick the lesson up (a reload: see lessonResume.ts), or null to
   * start from the first step. Read once, when the runner mounts.
   */
  resumeFrom?: LessonProgress | null;
  /** Told the progress after every look at the table, for saving. */
  onProgress?: (progress: LessonProgress) => void;
  /** Lays the Territories out when a card has landed in one (territoryTidy.ts).
   *  Asked before the runner looks, which waits until it is done. */
  tidy?: Tidier;
}

export interface LessonRunnerState {
  /** The runner's latest answer, or null before the table has loaded. */
  out: RunnerOutput | null;
  /**
   * A key for the speech bubble. It stays the same while the lesson moves
   * forward and changes on every refused attempt, so a "not that one" line is
   * said afresh even when it is the same line as last time.
   */
  lineKey: string;
  /**
   * True while the lesson is still on the line it was picked up at after a
   * reload: Tim is saying it again, not reacting to something just done.
   */
  resumed: boolean;
  /**
   * True when `out` is the runner's answer to the table as it is now. False
   * for the moment between a change on the table and the runner's look at it.
   */
  caughtUp: boolean;
  /**
   * The line with this text is on screen now. The bubble shows a line a
   * moment after the runner decides on it (it waits for the table to come to
   * rest), and an opponent's line gets its reading time from when it was
   * shown.
   */
  lineSeen: (text: string) => void;
  /** The learner tapped Next. */
  next: () => void;
  /** The learner tried something the table refused. Pass true when it was
   *  an allowed card put somewhere it may not go. */
  miss: (rightCardWrongPlace?: boolean, cardId?: string, reason?: MissReason) => void;
  /**
   * Development only: play the lesson by itself, with no pauses, until the
   * named step is showing (null stops). The learner's moves are made through
   * the same reducers the script uses.
   */
  fastForwardTo: (stepId: string | null) => void;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** What a learner following Tim would do at a `do` step, as reducer calls. */
async function actAsLearner(out: RunnerOutput, table: TableSnapshot, lesson: Lesson, reducers: LessonReducers) {
  // The card menu: the "Negated" or "Paralyzed" note, "Bottom of Deck" or "Top of Deck".
  const note = out.gate.notes[0];
  if (note) return void (await reducers.setNote(note.cardId, note.text));
  const underdeck = out.gate.menus.find((m) => m.items.includes('bottom-of-deck'));
  if (underdeck) return void (await reducers.moveCardToBottomOfDeck(underdeck.cardId));
  const topdeck = out.gate.menus.find((m) => m.items.includes('top-of-deck'));
  if (topdeck) return void (await reducers.moveCardToTopOfDeck(topdeck.cardId));
  // "Turn Face-Up" / "Turn Face-Down": the step's expectation names the state wanted.
  const flip = out.gate.menus.find((m) => m.items.includes('flip'));
  if (flip) return void (await reducers.flipCard(flip.cardId));
  const move = out.gate.moves[0];
  if (move) {
    const to = move.to[0];
    if (to.zone === 'battle') {
      // Beside the cards already there, as a learner would put it.
      const there = table.cards.filter((c) => c.zone === 'battle' && c.ownerSeat === to.seat && c.posX !== null);
      const slot = freeBattleSlot(there.map((c) => c.posX as number), table.battleCardRelW);
      // Their Hero, borrowed for the learner's side, keeps their coordinates.
      const borrowed = table.cards.find((c) => c.id === move.cardId)?.ownerSeat !== to.seat;
      const at = borrowed ? acrossTheTable(slot, table.battleCardRelW, table.battleCardRelH) : slot;
      if (table.battleState === '') await reducers.enterBattle(move.cardId, String(at.x), String(at.y));
      else await reducers.moveCard(move.cardId, 'battle', String(at.x), String(at.y), null);
    } else if (to.zone === 'territory') {
      await reducers.moveCard(move.cardId, 'territory', '0.3', '0.4', to.seat);
    } else {
      await reducers.moveCard(move.cardId, to.zone, '', '', to.seat);
    }
    return;
  }
  // The phase bar, to the one phase the step opens.
  const phase = out.gate.phases?.[0];
  if (phase) return void (await reducers.setPhase(phase));
  const control = out.gate.controls[0];
  if (control === 'end-turn') await reducers.endTurn();
  else if (control === 'win-battle' || control === 'battle-lost') await reducers.resolveBattle();
  else if (control === 'end-battle') await reducers.endBattle();
  else if (control === 'draw') {
    // One card, as a press on the deck takes: the top of the learner's own
    // deck goes to their hand. A step that draws two is asked again.
    const deck = table.cards.filter((c) => c.zone === 'deck' && c.ownerSeat === lesson.learnerSeat);
    const top = deck.sort((a, b) => a.zoneIndex - b.zoneIndex)[0];
    if (top) await reducers.moveCard(top.id, 'hand', '', '', lesson.learnerSeat);
  } else if (control === 'soul-chooser') {
    // The first soul the gate offers, or else the first in the Land of Bondage.
    const soul = out.gate.souls
      ? table.cards.find((c) => c.id === out.gate.souls?.[0])
      : table.cards.find((c) => c.zone === 'land-of-bondage' && c.ownerSeat === lesson.learnerSeat);
    if (soul) await reducers.surrenderSoul(soul.id);
  } else if (control === 'priority') {
    await reducers.requestPriority(lesson.learnerSeat);
  } else if (control === 'pass-initiative') {
    await reducers.passInitiative(lesson.learnerSeat);
  } else if (control === 'grant-priority') {
    // The other seat's pending ask, as Grant on the centre prompt answers it.
    const ask = table.requests?.find((r) => r.zone === 'action-priority' && r.fromSeat !== lesson.learnerSeat && r.status === 'pending');
    if (ask) await reducers.approveRequest(ask.id);
  }
}

/**
 * Runs `lesson` on the table described by `table` (null until the game has
 * loaded). `reducers` are the script's own calls: they must not be gated.
 * With `paused` the runner does nothing and keeps its place.
 */
export function useLessonRunner(
  lesson: Lesson | null,
  table: TableSnapshot | null,
  reducers: LessonReducers,
  paused = false,
  options: LessonRunnerOptions = {},
): LessonRunnerState {
  const [out, setOut] = useState<RunnerOutput | null>(null);
  const [tick, setTick] = useState(0);
  /** The table `out` was worked out from. */
  const [seenKey, setSeenKey] = useState('');
  const tableKey = table ? JSON.stringify(table) : '';
  const tableKeyRef = useRef(tableKey);
  tableKeyRef.current = tableKey;

  // Only the first render's `resumeFrom` counts.
  const [resumedAt] = useState(() => options.resumeFrom ?? null);
  const progressRef = useRef<LessonProgress>(resumedAt ?? startProgress());
  const onProgressRef = useRef(options.onProgress);
  onProgressRef.current = options.onProgress;
  const tidyRef = useRef(options.tidy);
  tidyRef.current = options.tidy;
  const tableRef = useRef(table);
  tableRef.current = table;
  const reducersRef = useRef(reducers);
  reducersRef.current = reducers;
  const lessonRef = useRef(lesson);
  lessonRef.current = lesson;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  /** A scripted call (or its pause) is in flight: the runner must not be asked again. */
  const busyRef = useRef(false);
  const aliveRef = useRef(true);
  const outKeyRef = useRef('');
  /** The runner's line, and since when: it was decided on, or (`seen`) it came on screen. */
  const lineRef = useRef<{ text: string; since: number; seen: boolean }>({ text: '', since: 0, seen: false });
  /** Whether the opponent is thinking, and since when: the step began, or its last action landed. */
  const thinkingRef = useRef<{ on: boolean; since: number; stepId: string | null }>({ on: false, since: 0, stepId: null });
  /** How long the last scripted call took to come back from the game server. */
  const callMsRef = useRef(0);
  const fastForwardRef = useRef<string | null>(null);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const evaluate = useCallback(() => {
    const currentLesson = lessonRef.current;
    const currentTable = tableRef.current;
    if (!currentLesson || !currentTable || busyRef.current || pausedRef.current || !aliveRef.current) return;

    // A card that has landed in a Territory finds its place first, so the next
    // line is decided, and Tim sits down, on a table that has stopped moving.
    const tidying = tidyRef.current?.(currentTable);
    if (tidying) {
      busyRef.current = true;
      void tidying
        .catch((e) => console.error('Lesson: a Territory could not be laid out', e))
        .then(() => sleep(AFTER_CALL_MS))
        .then(() => {
          busyRef.current = false;
          if (aliveRef.current) setTick((t) => t + 1);
        });
      return;
    }

    const result = runLesson(currentLesson, progressRef.current, currentTable);
    progressRef.current = result.progress;
    onProgressRef.current?.(result.progress);
    const key = JSON.stringify(result);
    if (key !== outKeyRef.current) {
      outKeyRef.current = key;
      setOut(result);
    }
    setSeenKey(tableKeyRef.current);
    const text = result.tutor?.text ?? '';
    if (text !== lineRef.current.text) lineRef.current = { text, since: Date.now(), seen: false };
    // A step that acts out an ability never says `thinking`, so the wait
    // before its first move is counted from when the step began.
    if (result.thinking !== thinkingRef.current.on || result.stepId !== thinkingRef.current.stepId) {
      thinkingRef.current = { on: result.thinking, since: Date.now(), stepId: result.stepId };
    }

    let fast = fastForwardRef.current !== null;
    if (fast && (result.stepId === fastForwardRef.current || result.status === 'complete' || result.status === 'stopped')) {
      fastForwardRef.current = null;
      fast = false;
    }

    const move = result.next;
    // A line with a Next button (a `say` step, or an opponent step that stops
    // for the learner) and a `do` step are the learner's to move on from.
    const tapNext = !!result.tutor?.showNext;
    const learnerTurn = fast && move.kind === 'wait' && (tapNext || result.status === 'do');
    if (move.kind === 'wait' && !learnerTurn) return;

    busyRef.current = true;
    const run = async () => {
      // A scripted call needs a moment to show on the table; a step that only
      // moved on in the runner's own books does not.
      let afterMs = AFTER_CALL_MS;
      try {
        if (move.kind === 'wait') {
          // Fast-forward: stand in for the learner.
          if (tapNext) progressRef.current = nextBubble(currentLesson, progressRef.current);
          else await actAsLearner(result, currentTable, currentLesson, reducersRef.current);
        } else if (move.kind === 'linger') {
          // The opponent's last move is on the table. Its line stays up for
          // the rest of its reading time, then the lesson moves on.
          if (!fast) {
            // The reading time counts from when the line came on screen.
            const giveUp = Date.now() + LINE_SEEN_WAIT_MS;
            while (aliveRef.current && lineRef.current.text && !lineRef.current.seen && Date.now() < giveUp) await sleep(50);
            await sleep(lingerMs(lineRef.current.text, Date.now() - lineRef.current.since));
          }
          if (!aliveRef.current) return;
          progressRef.current = finishOpponentStep(currentLesson, progressRef.current);
          afterMs = 0;
        } else {
          // The opponent "thinks" before each of its moves. The indicator has
          // been showing since the runner's answer first said `thinking`, so
          // the pause counts from then (or from its last move), not from now.
          // The move itself takes a moment to reach the table (a trip to the
          // game server), which the learner also sees as thinking; the last
          // trip's time is taken off as the best guess at this one's.
          if (move.kind === 'opponent' && !fast) {
            const thoughtFor = Date.now() - thinkingRef.current.since;
            const trip = Math.min(callMsRef.current, MAX_TRIP_ALLOWANCE_MS);
            await sleep(Math.max(0, thinkingPauseMs(move.first, Math.random()) - thoughtFor - trip));
          }
          if (!aliveRef.current) return;
          const sentAt = Date.now();
          const done =
            move.kind === 'repair'
              ? await runRepairs(move.repairs, reducersRef.current)
              : await runOpponentAction(move.action, reducersRef.current);
          if (move.kind !== 'repair') callMsRef.current = Date.now() - sentAt;
          if (move.kind === 'opponent') {
            // That move is on the table: any thinking from here is about the
            // next one. The runner is waiting to see this move (it will not
            // send it twice), so it can look again at once and say its line.
            thinkingRef.current = { ...thinkingRef.current, since: Date.now() };
            afterMs = 0;
          }
          if (done.status === 'rejected') {
            console.error('Lesson: a scripted call was rejected', done.failure);
            progressRef.current = failLesson(progressRef.current, done.failure);
          }
        }
      } catch (e) {
        // Only the fast-forward's own calls can throw; the driver never does.
        console.error('Lesson fast-forward failed', e);
        fastForwardRef.current = null;
      }
      if (!aliveRef.current) return;
      if (afterMs > 0) await sleep(afterMs);
      busyRef.current = false;
      if (aliveRef.current) setTick((t) => t + 1);
    };
    void run();
  }, []);

  // Ask the runner whenever the table changes, a call finishes, or the
  // runner is unpaused.
  useEffect(() => {
    if (!lesson || paused || tableKey === '') return;
    const timer = setTimeout(evaluate, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [lesson, paused, tableKey, tick, evaluate]);

  const next = useCallback(() => {
    const currentLesson = lessonRef.current;
    if (!currentLesson) return;
    progressRef.current = nextBubble(currentLesson, progressRef.current);
    evaluate();
    // A call was in flight: ask again once it has finished.
    if (busyRef.current) setTick((t) => t + 1);
  }, [evaluate]);

  const miss = useCallback((rightCardWrongPlace = false, cardId?: string, reason?: MissReason) => {
    // A refusal on a step with no "not that one" line has nothing new to say.
    const currentLesson = lessonRef.current;
    const step = currentLesson ? stepAt(currentLesson, progressRef.current) : undefined;
    if (!step || step.kind !== 'do') return;
    progressRef.current = noteMiss(progressRef.current, cardId, reason);
    // A step's first line is about picking the wrong thing ("Not that one.
    // Pick up Othniel."). When the learner had the right card and put it in
    // the wrong place, that is not true: go on to the line about where it goes.
    const lines = step.notThatOne.length;
    if (rightCardWrongPlace && lines > 1 && (progressRef.current.missCount - 1) % lines === 0) {
      progressRef.current = noteMiss(progressRef.current, cardId);
    }
    evaluate();
  }, [evaluate]);

  const fastForwardTo = useCallback((stepId: string | null) => {
    fastForwardRef.current = stepId;
    setTick((t) => t + 1);
  }, []);

  const lineSeen = useCallback((text: string) => {
    const line = lineRef.current;
    if (line.text === text && !line.seen) lineRef.current = { text, since: Date.now(), seen: true };
  }, []);

  const progress = out?.progress;
  const lineKey = progress && progress.missCount > 0 ? `miss-${progress.stepIndex}-${progress.missCount}` : 'line';
  const resumed =
    !!resumedAt && !!progress &&
    progress.stepIndex === resumedAt.stepIndex && progress.bubbleIndex === resumedAt.bubbleIndex;
  return { out, lineKey, resumed, caughtUp: seenKey === tableKey, lineSeen, next, miss, fastForwardTo };
}
