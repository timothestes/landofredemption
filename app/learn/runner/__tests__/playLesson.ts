// Test helper: plays a lesson against the in-memory table model the way the
// React glue will against the real table. Evaluate, keep the progress, carry
// out whatever the runner asks for, and otherwise do what a learner following
// Tim would do.

import type { CardRef, Lesson, LessonControl, Seat, ZoneRef } from '../../lessons/types';
import {
  failLesson,
  findCard,
  finishOpponentStep,
  nextBubble,
  runLesson,
  startProgress,
  type LessonGate,
  type LessonProgress,
  type RunnerOutput,
} from '../lessonRunner';
import { battleSideOf, type BattleSeat } from '@/app/play/lib/battleMath';
import { acrossTheTable, characterUnder, enhancementPlace, freeBattleSlot } from '../battleSlots';
import { runOpponentAction, runRepairs, type LessonReducers } from '../opponentDriver';
import type { ModelCard, TableModel } from '../tableModel';
import { tidierOn, type Screen } from './tidyTable';

/**
 * What the test learner does at a `do` step instead of the first thing the
 * gate allows: put a card in a zone, press a control, or choose Next (an
 * optional step passed up). `only`: the first thing the gate allows, but of
 * its card moves just these cards' (a step that lets several cards go down
 * before its control; none named, the control straight away).
 */
export type LearnerChoice = { card: CardRef; to: ZoneRef } | { control: LessonControl } | { only: CardRef[] } | 'next';

export interface PlayOptions {
  /** The learner lets go of cards in battle roughly where they belong, not exactly (see `learnerActs`). */
  byHand?: boolean;
  /** The screen the Territories are laid out for (a phone's is one card tall). Defaults to 'desktop'. */
  screen?: Screen;
  /** Reducers for the script's own calls. Defaults to the model. */
  reducers?: LessonReducers;
  /** Sees every answer the runner gives, before it is acted on. */
  onOutput?: (out: RunnerOutput) => void;
  /** Called once per `do` step, before the learner's move, to do something off-script first. */
  fumble?: (out: RunnerOutput) => void | Promise<void>;
  /** Make the first move an optional `do` step allows, instead of choosing Next. */
  takeOptional?: boolean;
  /**
   * The learner's pick at a `do` step, by the step's id (inside a route, the
   * route's own step ids). A pick the gate does not allow throws "choice not
   * allowed at <stepId>". A step not listed takes the first move allowed.
   * A lesson played to its end with a key that was never used (a typo, or
   * a route not taken) throws "choose keys never used: <ids>".
   */
  choose?: Record<string, LearnerChoice>;
  /** Carry on from here instead of the start (a test that stopped part-way). */
  start?: LessonProgress;
}

const isCharacter = (c: ModelCard) => c.def.type === 'Hero' || c.def.type === 'Evil Character';

/** The cards fighting on `side`, whoever owns them (a weapon tucked behind its warrior left out). */
export function battleRow(model: TableModel, side: Seat): ModelCard[] {
  const cardRelW = model.snapshot().battleCardRelW;
  return model.cards().filter((c) => c.zone === 'battle' && c.attachedTo === '' && battleSideOf({
    ownerSeat: String(c.ownerSeat) as BattleSeat, dbX: parseFloat(c.posX), cardRelW,
    strength: '', toughness: '', brigade: '', cardType: '', specialAbility: '', isFlipped: false, cardName: c.def.name,
  }) === String(side));
}

/**
 * Where the test learner lets go of a card in battle. Neatly: exactly where
 * the lesson would put it (battleSlots.ts), so there is nothing to tidy. By
 * hand: a character somewhere beside the ones already there, an enhancement
 * across the character it is played on, and neither at the row's height.
 * `side` is the half it goes to: across from its owner's for a Hero borrowed
 * by a band.
 */
function battleDrop(model: TableModel, card: ModelCard, side: Seat, byHand: boolean): { x: number; y: number } {
  const width = model.snapshot().battleCardRelW;
  const turned = (c: ModelCard, at: { x: number; y: number }) => (c.ownerSeat === side ? at : acrossTheTable(at, width, model.snapshot().battleCardRelH));
  const row = battleRow(model, side)
    .filter((c) => c.id !== card.id)
    .map((c) => ({ id: c.id, ...turned(c, { x: parseFloat(c.posX), y: parseFloat(c.posY) }), character: isCharacter(c) }));
  const host = isCharacter(card) ? null : characterUnder(null, row);
  if (byHand) {
    return turned(card, host
      ? { x: host.x + width * 0.6, y: 0.27 }
      : { x: Math.min(0.92, 0.63 + 0.1 * row.length), y: 0.31 });
  }
  return turned(card, host ? enhancementPlace(host, row, width) : freeBattleSlot(row.map((c) => c.x), width));
}

/** A card dropped on a zone, as the play table's client does it. */
async function dropCard(model: TableModel, cardId: string, to: ZoneRef, byHand: boolean): Promise<void> {
  if (to.zone === 'battle') {
    const at = battleDrop(model, model.cards().find((c) => c.id === cardId)!, to.seat, byHand);
    // The client opens a closed battle zone with enter_battle, and otherwise moves the card in.
    if (model.snapshot().battleState === '') await model.enterBattle(cardId, String(at.x), String(at.y));
    else await model.moveCard(cardId, 'battle', String(at.x), String(at.y), null);
  } else if (to.zone === 'territory') {
    await model.moveCard(cardId, 'territory', '0.3', '0.4', to.seat);
  } else {
    await model.moveCard(cardId, to.zone, '', '', to.seat);
  }
}

/** A live control pressed, as the learner. */
async function pressControl(model: TableModel, gate: LessonGate, control: LessonControl): Promise<void> {
  // The phase bar, to the one phase the step opens.
  if (control === 'phase-bar') {
    const phase = gate.phases?.[0];
    if (phase) return void (await model.setPhase(phase));
  }
  if (control === 'end-turn') return void (await model.endTurn());
  // One card at a time, as a press on the deck does.
  if (control === 'draw') return model.draw(0, 1);
  // Win Battle and Battle Lost are the same reducer.
  if (control === 'win-battle' || control === 'battle-lost') return void (await model.resolveBattle());
  // End Battle: nobody won.
  if (control === 'end-battle') return void (await model.endBattle());
  // The toolbar's Priority button, as the learner.
  if (control === 'priority') return void (await model.requestPriority(0));
  // The toolbar's "Your init", as the learner.
  if (control === 'pass-initiative') return void (await model.passInitiative(0));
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

/**
 * The one thing the gate allows, done the way the play table's client does
 * it. `byHand`: a card put into battle is let go of roughly where it belongs,
 * as a person does, and not exactly on its place.
 */
export async function learnerActs(model: TableModel, gate: LessonGate, byHand = false): Promise<void> {
  // The card menu: the "Negated" or "Paralyzed" note, "Bottom of Deck" or "Top of Deck".
  const note = gate.notes[0];
  if (note) return void (await model.setNote(note.cardId, note.text));
  const underdeck = gate.menus.find((m) => m.items.includes('bottom-of-deck'));
  if (underdeck) return void (await model.moveCardToBottomOfDeck(underdeck.cardId));
  const topdeck = gate.menus.find((m) => m.items.includes('top-of-deck'));
  if (topdeck) return void (await model.moveCardToTopOfDeck(topdeck.cardId));
  // "Turn Face-Up" / "Turn Face-Down".
  const flip = gate.menus.find((m) => m.items.includes('flip'));
  if (flip) return void (await model.flipCard(flip.cardId));
  const move = gate.moves[0];
  if (move) return dropCard(model, move.cardId, move.to[0], byHand);
  // The phase bar, to the one phase the step opens.
  if (gate.phases?.[0]) return pressControl(model, gate, 'phase-bar');
  return pressControl(model, gate, gate.controls[0]);
}

/**
 * What `choice` names, done if the gate allows it, and otherwise an error
 * naming the step. A card move must be one of the gate's moves, to a zone it
 * lists; a control must be live (the phase bar also when the step opens a phase).
 */
export async function learnerChooses(
  model: TableModel,
  gate: LessonGate,
  choice: Exclude<LearnerChoice, 'next'>,
  stepId: string | null,
  byHand = false,
): Promise<void> {
  const refused = () => new Error(`choice not allowed at ${stepId}`);
  if ('only' in choice) {
    const ids = new Set(choice.only.map((ref) => findCard(model.snapshot(), ref)?.id));
    return learnerActs(model, { ...gate, moves: gate.moves.filter((m) => ids.has(m.cardId)) }, byHand);
  }
  if ('control' in choice) {
    const live = gate.controls.includes(choice.control) || (choice.control === 'phase-bar' && !!gate.phases?.length);
    if (!live) throw refused();
    return pressControl(model, gate, choice.control);
  }
  const found = findCard(model.snapshot(), choice.card);
  const move = found && gate.moves.find((m) => m.cardId === found.id);
  const to = move?.to.find((z) => z.zone === choice.to.zone && z.seat === choice.to.seat);
  if (!found || !to) throw refused();
  return dropCard(model, found.id, to, byHand);
}

export async function playLesson(
  lesson: Lesson,
  model: TableModel,
  options: PlayOptions = {},
): Promise<{ out: RunnerOutput; trace: RunnerOutput[] }> {
  const reducers = options.reducers ?? model;
  const tidy = tidierOn(model, options.screen);
  const trace: RunnerOutput[] = [];
  const fumbled = new Set<string | null>();
  // The `choose` keys that fired: one that never does is reported at the end.
  const chosen = new Set<string>();
  let progress = options.start ?? startProgress();

  for (let i = 0; i < 2000; i++) {
    // The learner's client closes the learner's own granted ask for priority
    // as soon as it sees it (MultiplayerCanvas), as a toast says so.
    const granted = model.snapshot().requests?.find(
      (r) => r.zone === 'action-priority' && r.fromSeat === lesson.learnerSeat && r.status === 'approved' && r.action === '',
    );
    if (granted) await model.completeRequest(granted.id, false);

    // As the glue does: the Territories are laid out before each look at the table.
    let table = model.snapshot();
    const tidying = tidy(table);
    if (tidying) {
      await tidying;
      table = model.snapshot();
    }

    const out = runLesson(lesson, progress, table);
    progress = out.progress;
    trace.push(out);
    options.onOutput?.(out);
    if (out.status === 'complete') {
      const unused = Object.keys(options.choose ?? {}).filter((id) => !chosen.has(id));
      if (unused.length > 0) throw new Error(`choose keys never used: ${unused.join(', ')}`);
    }
    if (out.status === 'complete' || out.status === 'stopped') return { out, trace };

    const next = out.next;
    const choice = out.status === 'do' && out.stepId !== null ? options.choose?.[out.stepId] : undefined;
    if (next.kind === 'opponent' || next.kind === 'setPhase') {
      const result = await runOpponentAction(next.action, reducers);
      if (result.status === 'rejected') progress = failLesson(progress, result.failure);
    } else if (next.kind === 'repair') {
      const result = await runRepairs(next.repairs, reducers);
      if (result.status === 'rejected') progress = failLesson(progress, result.failure);
    } else if (next.kind === 'linger') {
      // The glue waits out the line's reading time here. A test does not.
      progress = finishOpponentStep(lesson, progress);
    } else if (out.tutor?.showNext && !(out.status === 'do' && (options.takeOptional || (choice && choice !== 'next')))) {
      // A `say` step's bubble, an opponent step that stops for the learner,
      // or an optional `do` step the learner passes up.
      if (choice === 'next' && out.stepId !== null) chosen.add(out.stepId);
      progress = nextBubble(lesson, progress);
    } else if (out.status === 'do') {
      if (options.fumble && !fumbled.has(out.stepId)) {
        fumbled.add(out.stepId);
        await options.fumble(out);
      } else if (choice === 'next') {
        // Next is only there on an optional step, and then it was taken above.
        throw new Error(`choice not allowed at ${out.stepId}`);
      } else if (choice) {
        if (out.stepId !== null) chosen.add(out.stepId);
        await learnerChooses(model, out.gate, choice, out.stepId, options.byHand);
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
