// Plays the first-battle lesson from the deal to the completion screen against
// the in-memory table model, doing each thing Tim asks for and letting the
// script play the opponent. This is the test that catches a deck order that
// does not match the steps.

import { describe, expect, it } from 'vitest';
import { computeInitiative, type BattleCardLike, type BattleSeat } from '@/app/play/lib/battleMath';
import { expectedDeck, soulsRedeemed, type RunnerOutput } from '../../../runner/lessonRunner';
import { createTableModel, type ModelCard, type TableModel } from '../../../runner/tableModel';
import { playLesson } from '../../../runner/__tests__/playLesson';
import type { Seat } from '../../types';
import { firstBattleLesson as lesson } from '../lesson';

const LEARNER: Seat = lesson.learnerSeat;
const OPPONENT: Seat = LEARNER === 0 ? 1 : 0;

const namesIn = (model: TableModel, zone: string, seat: Seat) =>
  model.cards().filter((c) => c.zone === zone && c.ownerSeat === seat).sort((a, b) => a.zoneIndex - b.zoneIndex).map((c) => c.def.name);
const hand = (model: TableModel, seat: Seat) => model.cards().filter((c) => c.zone === 'hand' && c.ownerSeat === seat);

/** The battle as the table's own battle maths sees it. */
function initiative(model: TableModel) {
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
  return computeInitiative(likes, String(model.battleAttackerSeat()) as BattleSeat, '');
}

const isCharacter = (c: ModelCard) => c.def.type === 'Hero' || c.def.type === 'Evil Character';

/**
 * A model that checks, whenever a character is discarded out of a battle,
 * that the numbers had it losing outright. Returns the names it saw defeated.
 */
function withBattleChecks(model: TableModel): { model: TableModel; defeated: string[] } {
  const defeated: string[] = [];
  const checked: TableModel = {
    ...model,
    async moveCard(cardId, toZone, posX, posY, toSeat) {
      const card = model.cards().find((c) => c.id === cardId)!;
      if (card.zone === 'battle' && toZone === 'discard' && isCharacter(card)) {
        // No tie, no stalemate: the side losing by the numbers is this card's.
        expect(initiative(model), card.def.name).toEqual({ kind: 'initiative', seat: String(card.ownerSeat), reason: 'losing' });
        defeated.push(card.def.name);
      }
      return model.moveCard(cardId, toZone, posX, posY, toSeat);
    },
  };
  return { model: checked, defeated };
}

describe('first-battle lesson: the whole script', () => {
  it('reaches the completion screen with three souls rescued', async () => {
    const { model, defeated } = withBattleChecks(createTableModel(lesson));
    const seenAt = new Map<string, RunnerOutput>();

    const { out, trace } = await playLesson(lesson, model, {
      onOutput: (o) => {
        if (o.stepId === null || seenAt.has(o.stepId)) return;
        seenAt.set(o.stepId, o);

        // What Tim says has to be true of the table at that moment.
        if (o.stepId === 'unblocked') {
          expect(initiative(model)).toEqual({ kind: 'waiting-blocker' });
          expect(hand(model, OPPONENT).filter((c) => c.def.type === 'Evil Character')).toEqual([]);
        }
        if (o.stepId === 'losing') {
          // "Right now Samson is losing."
          expect(initiative(model)).toEqual({ kind: 'initiative', seat: String(LEARNER), reason: 'losing' });
        }
        if (o.stepId === 'numbers-2') {
          // "So now your opponent is losing, and they may play next."
          expect(initiative(model)).toEqual({ kind: 'initiative', seat: String(OPPONENT), reason: 'losing' });
          expect(hand(model, OPPONENT).filter((c) => c.def.type === 'EE').map((c) => c.def.name)).toEqual(['Come and Fight']);
        }
        if (o.stepId === 'losing-again') {
          // "You are losing again, so it is your turn to play."
          expect(initiative(model)).toEqual({ kind: 'initiative', seat: String(LEARNER), reason: 'losing' });
        }
        if (o.stepId === 'numbers-3') {
          // "Your opponent is losing again, and has nothing left to play."
          expect(initiative(model)).toEqual({ kind: 'initiative', seat: String(OPPONENT), reason: 'losing' });
          expect(hand(model, OPPONENT).filter((c) => c.def.type === 'EE')).toEqual([]);
        }
        if (o.stepId === 'losing-2') {
          // "You have no evil enhancement to help them."
          expect(initiative(model)).toEqual({ kind: 'initiative', seat: String(LEARNER), reason: 'losing' });
          expect(hand(model, LEARNER).filter((c) => c.def.alignment === 'Evil')).toEqual([]);
        }
        if (o.stepId === 'dominant') expect(hand(model, LEARNER).map((c) => c.def.name)).toContain('Son of God');
      },
    });

    expect(out.status).toBe('complete');
    expect(out.stepId).toBe('done');
    expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(3);
    expect(soulsRedeemed(model.snapshot(), OPPONENT)).toBe(1);

    // Every step was shown, in order: none was skipped because the table
    // already matched it, and none was reached out of turn.
    expect([...seenAt.keys()]).toEqual(lesson.steps.map((s) => s.id));
    // The script and the table never disagreed: nothing needed putting right.
    expect(trace.filter((t) => t.next.kind === 'repair')).toEqual([]);

    // Three battles were decided by the numbers; the first rescue was unblocked.
    expect(defeated).toEqual(['Asahel', 'Goliath', 'Egyptian Charioteers']);

    // Where everything ended up.
    expect(namesIn(model, 'land-of-redemption', LEARNER)).toEqual([
      'Lost Soul "Widow" [I Kings 17:12]',
      'Lost Soul "Lost Boy" [Ezekiel 34:12]',
      'Lost Soul "Prisoner" [Isaiah 42:7]',
    ]);
    expect(namesIn(model, 'territory', LEARNER).sort()).toEqual(['Samson', 'Son of God']);
    expect(namesIn(model, 'discard', LEARNER).sort()).toEqual(['Egyptian Charioteers', 'Honey from a Lion', 'Strength']);
    expect(namesIn(model, 'hand', LEARNER).sort()).toEqual(['Gideon', 'Jephthah, the Rash', 'Tall Egyptian']);
    expect(namesIn(model, 'territory', OPPONENT)).toEqual(['Abishai']);
    expect(namesIn(model, 'discard', OPPONENT).sort()).toEqual(['Asahel', 'Come and Fight', 'Goliath']);
    expect(namesIn(model, 'deck', LEARNER)).toEqual(["Pharaoh's Horsemen", "Pharaoh's Butler"]);
    expect(namesIn(model, 'deck', OPPONENT)).toEqual(['David']);
    expect(model.snapshot()).toMatchObject({ turnSeat: LEARNER, battleState: '' });
  });

  it('deals the opening the first turn needs', () => {
    const model = createTableModel(lesson);
    expect(namesIn(model, 'hand', LEARNER)).toEqual(['Samson', 'Egyptian Charioteers']);
    expect(namesIn(model, 'hand', OPPONENT)).toEqual(['Asahel', 'Joab']);
    expect(namesIn(model, 'land-of-bondage', LEARNER)).toHaveLength(3);
    expect(namesIn(model, 'land-of-bondage', OPPONENT)).toHaveLength(3);
    expect(model.snapshot()).toMatchObject({ turnSeat: LEARNER, phase: 'draw', battleState: '' });
  });

  it('keeps the turn bar on the phase each part of the turn is in', async () => {
    const model = createTableModel(lesson);
    const phaseAt = new Map<string, string>();
    await playLesson(lesson, model, {
      onOutput: (o) => {
        // Read once the step is waiting on the learner, after any phase change.
        if (o.stepId && o.next.kind === 'wait' && !phaseAt.has(o.stepId)) phaseAt.set(o.stepId, model.snapshot().phase);
      },
    });
    expect(phaseAt.get('welcome')).toBe('draw');
    expect(phaseAt.get('place-hero')).toBe('preparation');
    expect(phaseAt.get('attack-1')).toBe('battle');
    // The server moves on to discard when a battle ends in the battle phase.
    expect(phaseAt.get('end-turn-1')).toBe('discard');
    expect(phaseAt.get('block-1')).toBe('battle');
    expect(phaseAt.get('turn-3')).toBe('draw');
    expect(phaseAt.get('play-strength')).toBe('battle');
    expect(phaseAt.get('play-second')).toBe('battle');
    expect(phaseAt.get('give-soul')).toBe('battle');
    expect(phaseAt.get('dominant')).toBe('draw');
  });

  it('still finishes when the learner draws a stray card before every step', async () => {
    const model = createTableModel(lesson);
    let repairs = 0;
    const { out } = await playLesson(lesson, model, {
      fumble: (o) => {
        // Before every repair below, the deck is what the script says.
        expect(namesIn(model, 'deck', LEARNER), o.stepId ?? '').toEqual(expectedDeck(lesson, o.progress.stepIndex, LEARNER));
        model.draw(LEARNER, 1);
      },
      onOutput: (o) => {
        if (o.next.kind !== 'repair') return;
        repairs++;
        // Tim says the step's "not that one" line while the card goes back.
        const step = lesson.steps[o.progress.stepIndex];
        if (step.kind === 'do') expect(step.notThatOne).toContain(o.tutor!.text);
      },
    });
    expect(out.status).toBe('complete');
    expect(repairs).toBe(lesson.steps.filter((s) => s.kind === 'do').length);
    expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(3);
    expect(namesIn(model, 'deck', LEARNER)).toEqual(["Pharaoh's Horsemen", "Pharaoh's Butler"]);
    expect(namesIn(model, 'hand', LEARNER).sort()).toEqual(['Gideon', 'Jephthah, the Rash', 'Tall Egyptian']);
  });

  it('stops, rather than hangs, when the game server refuses a scripted move', async () => {
    const model = createTableModel(lesson);
    const { out } = await playLesson(lesson, model, {
      reducers: { ...model, surrenderSoul: () => Promise.reject(new Error('No soul surrender is pending')) },
    });
    expect(out.status).toBe('stopped');
    expect(out.stepId).toBe('soul-1');
    expect(out.tutor!.text).toBe(lesson.stopped.text);
    expect(out.failure).toEqual({ action: 'chooseSoul', reducer: 'surrenderSoul', message: 'No soul surrender is pending' });
  });
});
