// Test helper for a lesson's whole-script test: a table model that checks why
// every character leaves an open battle.
//
// A character may be moved out of a battle for one of two reasons. The
// numbers have it defeated and it is discarded (its side losing outright, or
// both sides defeated at once in a mutual destruction, where each character
// is discarded in turn); or a card's ability took it out, which the script
// has to say, by naming the card in the step's `leavesBattleByAbility`.
// Anything else is refused, as the game server would
// refuse a call, and written down in `problems`: a scripted discard of a
// character that was not losing is a mistake in the numbers or the deck
// order, and that is what this catches. A test asserts `problems` is empty.
//
// The end of a battle (everything going home at once) does not come through
// here; that is the table's own doing, not a move.

import { computeInitiative, type BattleCardLike, type BattleSeat } from '@/app/play/lib/battleMath';
import type { Lesson, Seat } from '../../lessons/types';
import type { RunnerOutput } from '../lessonRunner';
import type { ModelCard, TableModel } from '../tableModel';

/** The battle as the table's own battle maths sees it. `lastPlay` only matters when nobody is losing. */
export function initiative(model: TableModel, lastPlay: Seat | null = null) {
  const likes: BattleCardLike[] = model.cards().filter((c) => c.zone === 'battle').map((c) => ({
    ownerSeat: String(c.ownerSeat) as BattleSeat,
    dbX: parseFloat(c.posX || '0'),
    cardRelW: model.snapshot().battleCardRelW,
    strength: c.def.strength,
    toughness: c.def.toughness,
    brigade: c.def.brigade,
    cardType: c.def.type,
    specialAbility: c.def.ability,
    isFlipped: false,
    cardName: c.def.name,
  }));
  return computeInitiative(likes, String(model.battleAttackerSeat()) as BattleSeat, lastPlay === null ? '' : (String(lastPlay) as BattleSeat));
}

/** What `initiative` gives when `seat` is losing by the numbers. */
export const losing = (seat: Seat) => ({ kind: 'initiative', seat: String(seat), reason: 'losing' });

const isCharacter = (c: ModelCard) => c.def.type === 'Hero' || c.def.type === 'Evil Character';

export interface BattleChecks {
  /** Play the lesson on this, in place of the model it wraps. */
  model: TableModel;
  /** Pass every answer of the runner's here (playLesson's `onOutput`), so the checks know which step is on. */
  see: (out: RunnerOutput) => void;
  /** Characters discarded out of a battle with the numbers against them, in order. */
  defeated: string[];
  /** Characters a declared ability took out of a battle, in order. */
  byAbility: string[];
  /**
   * Every move the check refused, in words. Assert it is empty: a refused
   * move the script made stops the lesson instead of throwing (the driver
   * turns a refused call into a stopped lesson), so the reason is only here.
   */
  problems: string[];
}

export function withBattleChecks(lesson: Lesson, model: TableModel): BattleChecks {
  const defeated: string[] = [];
  const byAbility: string[] = [];
  const problems: string[] = [];
  /** Characters that were in a mutual destruction when its first one was discarded. */
  const doomed = new Set<string>();
  let stepId: string | null = null;

  const checked: TableModel = {
    ...model,
    async moveCard(cardId, toZone, posX, posY, toSeat) {
      const card = model.cards().find((c) => c.id === cardId)!;
      if (card.zone === 'battle' && toZone !== 'battle' && isCharacter(card)) {
        const step = lesson.steps.find((s) => s.id === stepId);
        const declared = (step?.leavesBattleByAbility ?? []).some(
          (ref) => ref.seat === card.homeSeat && ref.name === card.def.name,
        );
        if (declared) {
          byAbility.push(card.def.name);
        } else {
          let beaten = false;
          if (toZone === 'discard' && doomed.delete(card.id)) {
            beaten = true;
          } else if (toZone === 'discard') {
            const state = initiative(model, card.ownerSeat);
            if (state.kind === 'initiative' && state.reason === 'mutual-destruction') {
              // Both sides are defeated at once. The others follow this one out.
              for (const c of model.cards()) if (c.zone === 'battle' && isCharacter(c) && c !== card) doomed.add(c.id);
              beaten = true;
            } else {
              // No tie, no stalemate: the side losing by the numbers is this card's.
              beaten = JSON.stringify(initiative(model)) === JSON.stringify(losing(card.ownerSeat));
            }
          }
          if (!beaten) {
            const problem =
              toZone === 'discard'
                ? `${stepId}: ${card.def.name} was discarded from battle, but the numbers do not have it losing ` +
                  `(${JSON.stringify(initiative(model))}) and the step does not name it in leavesBattleByAbility`
                : `${stepId}: ${card.def.name} left the battle for ${toZone}, and the step does not name it in leavesBattleByAbility`;
            problems.push(problem);
            throw new Error(problem);
          }
          defeated.push(card.def.name);
        }
      }
      return model.moveCard(cardId, toZone, posX, posY, toSeat);
    },
  };
  return { model: checked, see: (out) => { stepId = out.stepId; }, defeated, byAbility, problems };
}
