// Test helper: plays a lesson against the in-memory table model the way the
// React glue will against the real table. Evaluate, keep the progress, carry
// out whatever the runner asks for, and otherwise do what a learner following
// Tim would do.

import type { Lesson } from '../../lessons/types';
import {
  failLesson,
  finishOpponentStep,
  nextBubble,
  runLesson,
  startProgress,
  type LessonGate,
  type RunnerOutput,
} from '../lessonRunner';
import { runOpponentAction, runRepairs, type LessonReducers } from '../opponentDriver';
import type { TableModel } from '../tableModel';

export interface PlayOptions {
  /** Reducers for the script's own calls. Defaults to the model. */
  reducers?: LessonReducers;
  /** Sees every answer the runner gives, before it is acted on. */
  onOutput?: (out: RunnerOutput) => void;
  /** Called once per `do` step, before the learner's move, to do something off-script first. */
  fumble?: (out: RunnerOutput) => void | Promise<void>;
}

/** The one thing the gate allows, done the way the play table's client does it. */
export async function learnerActs(model: TableModel, gate: LessonGate): Promise<void> {
  const move = gate.moves[0];
  if (move) {
    const to = move.to[0];
    if (to.zone === 'battle') {
      // A learner puts each card beside the ones already there, not on top:
      // roughly a card and a half further out each time, by hand and uneven.
      const card = model.cards().find((c) => c.id === move.cardId)!;
      const alreadyThere = model.cards().filter((c) => c.zone === 'battle' && c.ownerSeat === card.ownerSeat).length;
      const x = String(Math.min(0.92, 0.62 + 0.1 * alreadyThere));
      // The client opens a closed battle zone with enter_battle, and otherwise moves the card in.
      if (model.snapshot().battleState === '') await model.enterBattle(move.cardId, x, '0.05');
      else await model.moveCard(move.cardId, 'battle', x, '0.05', null);
    } else if (to.zone === 'territory') {
      await model.moveCard(move.cardId, 'territory', '0.3', '0.4', to.seat);
    } else {
      await model.moveCard(move.cardId, to.zone, '', '', to.seat);
    }
    return;
  }
  const control = gate.controls[0];
  if (control === 'end-turn') return void (await model.endTurn());
  // One card at a time, as a press on the deck does.
  if (control === 'draw') return model.draw(0, 1);
  // Win Battle and Battle Lost are the same reducer.
  if (control === 'win-battle' || control === 'battle-lost') return void (await model.resolveBattle());
  // End Battle: nobody won.
  if (control === 'end-battle') return void (await model.endBattle());
  if (control === 'soul-chooser') {
    const learner = 0;
    const soul = model.cards().find((c) => c.zone === 'land-of-bondage' && c.ownerSeat === learner);
    if (!soul) throw new Error('The learner has no soul to give up');
    return void (await model.surrenderSoul(soul.id));
  }
  throw new Error('The gate allows nothing');
}

export async function playLesson(
  lesson: Lesson,
  model: TableModel,
  options: PlayOptions = {},
): Promise<{ out: RunnerOutput; trace: RunnerOutput[] }> {
  const reducers = options.reducers ?? model;
  const trace: RunnerOutput[] = [];
  const fumbled = new Set<string | null>();
  let progress = startProgress();

  for (let i = 0; i < 2000; i++) {
    const out = runLesson(lesson, progress, model.snapshot());
    progress = out.progress;
    trace.push(out);
    options.onOutput?.(out);
    if (out.status === 'complete' || out.status === 'stopped') return { out, trace };

    const next = out.next;
    if (next.kind === 'opponent' || next.kind === 'setPhase') {
      const result = await runOpponentAction(next.action, reducers);
      if (result.status === 'rejected') progress = failLesson(progress, result.failure);
    } else if (next.kind === 'repair') {
      const result = await runRepairs(next.repairs, reducers);
      if (result.status === 'rejected') progress = failLesson(progress, result.failure);
    } else if (next.kind === 'linger') {
      // The glue waits out the line's reading time here. A test does not.
      progress = finishOpponentStep(lesson, progress);
    } else if (out.tutor?.showNext) {
      // A `say` step's bubble, or an opponent step that stops for the learner.
      progress = nextBubble(lesson, progress);
    } else if (out.status === 'do') {
      if (options.fumble && !fumbled.has(out.stepId)) {
        fumbled.add(out.stepId);
        await options.fumble(out);
      } else if (out.gate.moves.length + out.gate.controls.length === 0) {
        // Usually a deck order that does not deliver the card the step needs.
        throw new Error(`Step "${out.stepId}" asks the learner for something the table does not allow`);
      } else {
        await learnerActs(model, out.gate);
      }
    } else {
      throw new Error(`The lesson is waiting on nothing at step "${out.stepId}" (${out.status})`);
    }
  }
  throw new Error('The lesson did not finish');
}
