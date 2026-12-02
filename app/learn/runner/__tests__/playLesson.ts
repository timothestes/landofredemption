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
  type LessonProgress,
  type RunnerOutput,
} from '../lessonRunner';
import { characterUnder, enhancementPlace, freeBattleSlot } from '../battleSlots';
import { runOpponentAction, runRepairs, type LessonReducers } from '../opponentDriver';
import type { ModelCard, TableModel } from '../tableModel';

export interface PlayOptions {
  /** The learner lets go of cards in battle roughly where they belong, not exactly (see `learnerActs`). */
  byHand?: boolean;
  /** Reducers for the script's own calls. Defaults to the model. */
  reducers?: LessonReducers;
  /** Sees every answer the runner gives, before it is acted on. */
  onOutput?: (out: RunnerOutput) => void;
  /** Called once per `do` step, before the learner's move, to do something off-script first. */
  fumble?: (out: RunnerOutput) => void | Promise<void>;
  /** Make the first move an optional `do` step allows, instead of choosing Next. */
  takeOptional?: boolean;
  /** Carry on from here instead of the start (a test that stopped part-way). */
  start?: LessonProgress;
}

const isCharacter = (c: ModelCard) => c.def.type === 'Hero' || c.def.type === 'Evil Character';

/**
 * Where the test learner lets go of a card in battle. Neatly: exactly where
 * the lesson would put it (battleSlots.ts), so there is nothing to tidy. By
 * hand: a character somewhere beside the ones already there, an enhancement
 * across the character it is played on, and neither at the row's height.
 */
function battleDrop(model: TableModel, card: ModelCard, byHand: boolean): { x: number; y: number } {
  const row = model
    .cards()
    .filter((c) => c.zone === 'battle' && c.ownerSeat === card.ownerSeat && c.id !== card.id && c.attachedTo === '')
    .map((c) => ({ id: c.id, x: parseFloat(c.posX), y: parseFloat(c.posY), character: isCharacter(c) }));
  const width = model.snapshot().battleCardRelW;
  const host = isCharacter(card) ? null : characterUnder(null, row);
  if (byHand) {
    return host
      ? { x: host.x + width * 0.6, y: 0.27 }
      : { x: Math.min(0.92, 0.63 + 0.1 * row.length), y: 0.31 };
  }
  return host ? enhancementPlace(host, row, width) : freeBattleSlot(row.map((c) => c.x), width);
}

/**
 * The one thing the gate allows, done the way the play table's client does
 * it. `byHand`: a card put into battle is let go of roughly where it belongs,
 * as a person does, and not exactly on its place.
 */
export async function learnerActs(model: TableModel, gate: LessonGate, byHand = false): Promise<void> {
  // The card menu: the "Negated" note, or "Bottom of Deck".
  const note = gate.notes[0];
  if (note) return void (await model.setNote(note.cardId, note.text));
  const underdeck = gate.menus.find((m) => m.items.includes('bottom-of-deck'));
  if (underdeck) return void (await model.moveCardToBottomOfDeck(underdeck.cardId));
  const move = gate.moves[0];
  if (move) {
    const to = move.to[0];
    if (to.zone === 'battle') {
      const at = battleDrop(model, model.cards().find((c) => c.id === move.cardId)!, byHand);
      // The client opens a closed battle zone with enter_battle, and otherwise moves the card in.
      if (model.snapshot().battleState === '') await model.enterBattle(move.cardId, String(at.x), String(at.y));
      else await model.moveCard(move.cardId, 'battle', String(at.x), String(at.y), null);
    } else if (to.zone === 'territory') {
      await model.moveCard(move.cardId, 'territory', '0.3', '0.4', to.seat);
    } else {
      await model.moveCard(move.cardId, to.zone, '', '', to.seat);
    }
    return;
  }
  // The phase bar, to the one phase the step opens.
  const phase = gate.phases?.[0];
  if (phase) return void (await model.setPhase(phase));
  const control = gate.controls[0];
  if (control === 'end-turn') return void (await model.endTurn());
  // One card at a time, as a press on the deck does.
  if (control === 'draw') return model.draw(0, 1);
  // Win Battle and Battle Lost are the same reducer.
  if (control === 'win-battle' || control === 'battle-lost') return void (await model.resolveBattle());
  // End Battle: nobody won.
  if (control === 'end-battle') return void (await model.endBattle());
  // The toolbar's Priority button, as the learner.
  if (control === 'priority') return void (await model.requestPriority(0));
  // Grant, on the centre prompt: the other seat's pending ask.
  if (control === 'grant-priority') {
    const ask = model.snapshot().requests?.find((r) => r.zone === 'action-priority' && r.fromSeat === 1 && r.status === 'pending');
    if (!ask) throw new Error('No ask for priority to grant');
    return void (await model.approveRequest(ask.id));
  }
  if (control === 'soul-chooser') {
    const learner = 0;
    // The first soul the gate offers, or else the first in the Land of Bondage.
    const soul = gate.souls
      ? model.cards().find((c) => c.id === gate.souls?.[0])
      : model.cards().find((c) => c.zone === 'land-of-bondage' && c.ownerSeat === learner);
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
  let progress = options.start ?? startProgress();

  for (let i = 0; i < 2000; i++) {
    // The learner's client closes the learner's own granted ask for priority
    // as soon as it sees it (MultiplayerCanvas), as a toast says so.
    const granted = model.snapshot().requests?.find(
      (r) => r.zone === 'action-priority' && r.fromSeat === lesson.learnerSeat && r.status === 'approved' && r.action === '',
    );
    if (granted) await model.completeRequest(granted.id, false);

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
    } else if (out.tutor?.showNext && !(out.status === 'do' && options.takeOptional)) {
      // A `say` step's bubble, an opponent step that stops for the learner,
      // or an optional `do` step the learner passes up.
      progress = nextBubble(lesson, progress);
    } else if (out.status === 'do') {
      if (options.fumble && !fumbled.has(out.stepId)) {
        fumbled.add(out.stepId);
        await options.fumble(out);
      } else if (out.gate.moves.length + out.gate.controls.length + out.gate.menus.length + (out.gate.phases?.length ?? 0) === 0) {
        // Usually a deck order that does not deliver the card the step needs.
        throw new Error(`Step "${out.stepId}" asks the learner for something the table does not allow`);
      } else {
        await learnerActs(model, out.gate, options.byHand);
      }
    } else {
      throw new Error(`The lesson is waiting on nothing at step "${out.stepId}" (${out.status})`);
    }
  }
  throw new Error('The lesson did not finish');
}
