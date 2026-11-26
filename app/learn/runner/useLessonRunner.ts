'use client';

// React glue for the lesson runner. It keeps the learner's progress, asks the
// pure runner what should happen each time the table changes, and carries out
// what the runner asks for through the opponent driver. It holds no wording
// and no rules: those are in the lesson data and the runner.
//
// The one thing it adds is time. The runner answers at once; a person needs a
// moment to read what Tim said before the opponent moves, and a moment to see
// the move before Tim says the next thing.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Lesson, TableSnapshot } from '../lessons/types';
import {
  failLesson,
  nextBubble,
  noteMiss,
  runLesson,
  startProgress,
  type LessonProgress,
  type RunnerOutput,
} from './lessonRunner';
import { OPPONENT_PAUSE_MS, runOpponentAction, runRepairs, type LessonReducers } from './opponentDriver';

/** A changed table is read after this long, so every row of one server
 *  transaction has reached React before the runner looks. */
const SETTLE_MS = 40;
/** After a scripted call the table is given this long to show its result. */
const AFTER_CALL_MS = 120;
/** How long a move is left on show before Tim's next line replaces this one. */
const LINGER_MS = 1000;

/** Time to read a line before the opponent acts on it. The bubble types at
 *  about 50 characters a second; this allows for that and a read-through. */
export function readingTimeMs(text: string): number {
  return Math.min(6000, Math.max(1600, 600 + text.length * 50));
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
  /** The learner tapped Next. */
  next: () => void;
  /** The learner tried something the table refused. Pass true when it was
   *  an allowed card put somewhere it may not go. */
  miss: (rightCardWrongPlace?: boolean) => void;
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
  const move = out.gate.moves[0];
  if (move) {
    const to = move.to[0];
    if (to.zone === 'battle') {
      if (table.battleState === '') await reducers.enterBattle(move.cardId, '0.62', '0.05');
      else await reducers.moveCard(move.cardId, 'battle', '0.62', '0.05', null);
    } else if (to.zone === 'territory') {
      await reducers.moveCard(move.cardId, 'territory', '0.3', '0.4', to.seat);
    } else {
      await reducers.moveCard(move.cardId, to.zone, '', '', to.seat);
    }
    return;
  }
  const control = out.gate.controls[0];
  if (control === 'end-turn') await reducers.endTurn();
  else if (control === 'win-battle' || control === 'battle-lost') await reducers.resolveBattle();
  else if (control === 'soul-chooser') {
    const soul = table.cards.find((c) => c.zone === 'land-of-bondage' && c.ownerSeat === lesson.learnerSeat);
    if (soul) await reducers.surrenderSoul(soul.id);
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
): LessonRunnerState {
  const [out, setOut] = useState<RunnerOutput | null>(null);
  const [tick, setTick] = useState(0);

  const progressRef = useRef<LessonProgress>(startProgress());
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
  /** The line now showing, and when it appeared. */
  const lineRef = useRef<{ text: string; since: number }>({ text: '', since: 0 });
  const fastForwardRef = useRef<string | null>(null);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const evaluate = useCallback(() => {
    const currentLesson = lessonRef.current;
    const currentTable = tableRef.current;
    if (!currentLesson || !currentTable || busyRef.current || pausedRef.current || !aliveRef.current) return;

    const result = runLesson(currentLesson, progressRef.current, currentTable);
    progressRef.current = result.progress;
    const key = JSON.stringify(result);
    if (key !== outKeyRef.current) {
      outKeyRef.current = key;
      setOut(result);
    }
    const text = result.tutor?.text ?? '';
    if (text !== lineRef.current.text) lineRef.current = { text, since: Date.now() };

    let fast = fastForwardRef.current !== null;
    if (fast && (result.stepId === fastForwardRef.current || result.status === 'complete' || result.status === 'stopped')) {
      fastForwardRef.current = null;
      fast = false;
    }

    const move = result.next;
    const learnerTurn = fast && move.kind === 'wait' && (result.status === 'say' || result.status === 'do');
    if (move.kind === 'wait' && !learnerTurn) return;

    busyRef.current = true;
    const run = async () => {
      let lingerMs = 0;
      try {
        if (move.kind === 'wait') {
          // Fast-forward: stand in for the learner.
          if (result.status === 'say') progressRef.current = nextBubble(currentLesson, progressRef.current);
          else await actAsLearner(result, currentTable, currentLesson, reducersRef.current);
        } else {
          if (move.kind === 'opponent' && !fast) {
            // Long enough to read the line the move belongs to, and never less
            // than the driver's own pause between two moves.
            const readFor = readingTimeMs(lineRef.current.text) - (Date.now() - lineRef.current.since);
            await sleep(Math.max(OPPONENT_PAUSE_MS, lineRef.current.text ? readFor : 0));
            lingerMs = LINGER_MS;
          }
          if (!aliveRef.current) return;
          const done =
            move.kind === 'repair'
              ? await runRepairs(move.repairs, reducersRef.current)
              : await runOpponentAction(move.action, reducersRef.current);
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
      await sleep(AFTER_CALL_MS + lingerMs);
      busyRef.current = false;
      if (aliveRef.current) setTick((t) => t + 1);
    };
    void run();
  }, []);

  // Ask the runner whenever the table changes, a call finishes, or the
  // runner is unpaused.
  const tableKey = table ? JSON.stringify(table) : '';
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

  const miss = useCallback((rightCardWrongPlace = false) => {
    // A refusal on a step with no "not that one" line has nothing new to say.
    const currentLesson = lessonRef.current;
    const step = currentLesson?.steps[progressRef.current.stepIndex];
    if (!step || step.kind !== 'do') return;
    progressRef.current = noteMiss(progressRef.current);
    // A step's first line is about picking the wrong thing ("Not that one.
    // Pick up Othniel."). When the learner had the right card and put it in
    // the wrong place, that is not true: go on to the line about where it goes.
    const lines = step.notThatOne.length;
    if (rightCardWrongPlace && lines > 1 && (progressRef.current.missCount - 1) % lines === 0) {
      progressRef.current = noteMiss(progressRef.current);
    }
    evaluate();
  }, [evaluate]);

  const fastForwardTo = useCallback((stepId: string | null) => {
    fastForwardRef.current = stepId;
    setTick((t) => t + 1);
  }, []);

  const progress = out?.progress;
  const lineKey = progress && progress.missCount > 0 ? `miss-${progress.stepIndex}-${progress.missCount}` : 'line';
  return { out, lineKey, next, miss, fastForwardTo };
}
