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
/** What is left of the learner's deck at the end: the cards the script never draws. */
const UNDRAWN = ["Ehud's Dagger", 'Deborah the Judge', 'Egyptian Archer', 'Tall Egyptian', 'Pharaoh, Hard Hearted'];

const namesIn = (model: TableModel, zone: string, seat: Seat) =>
  model.cards().filter((c) => c.zone === zone && c.ownerSeat === seat).sort((a, b) => a.zoneIndex - b.zoneIndex).map((c) => c.def.name);
const hand = (model: TableModel, seat: Seat) => model.cards().filter((c) => c.zone === 'hand' && c.ownerSeat === seat);
const held = (model: TableModel, seat: Seat, type: string) => hand(model, seat).filter((c) => c.def.type === type).map((c) => c.def.name);

/** The battle as the table's own battle maths sees it. `lastPlay` only matters when nobody is losing. */
function initiative(model: TableModel, lastPlay: Seat | null = null) {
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

const losing = (seat: Seat) => ({ kind: 'initiative', seat: String(seat), reason: 'losing' });
const isCharacter = (c: ModelCard) => c.def.type === 'Hero' || c.def.type === 'Evil Character';

/**
 * A model that checks, whenever a character is discarded out of a battle,
 * that the numbers had it defeated: its side losing outright, or both sides
 * defeated at once (a mutual destruction, where the second character leaves
 * after the first has gone). Returns the names it saw defeated.
 */
function withBattleChecks(model: TableModel): { model: TableModel; defeated: string[] } {
  const defeated: string[] = [];
  /** Characters that were in a mutual destruction when its first one left. */
  const doomed = new Set<string>();
  const checked: TableModel = {
    ...model,
    async moveCard(cardId, toZone, posX, posY, toSeat) {
      const card = model.cards().find((c) => c.id === cardId)!;
      if (card.zone === 'battle' && toZone === 'discard' && isCharacter(card)) {
        if (!doomed.delete(card.id)) {
          const state = initiative(model, card.ownerSeat);
          if (state.kind === 'initiative' && state.reason === 'mutual-destruction') {
            for (const c of model.cards()) if (c.zone === 'battle' && isCharacter(c) && c !== card) doomed.add(c.id);
          } else {
            // No tie, no stalemate: the side losing by the numbers is this card's.
            expect(state, card.def.name).toEqual(losing(card.ownerSeat));
          }
        }
        defeated.push(card.def.name);
      }
      return model.moveCard(cardId, toZone, posX, posY, toSeat);
    },
  };
  return { model: checked, defeated };
}

describe('first-battle lesson: the whole script', () => {
  it('reaches the completion screen with four souls rescued', async () => {
    const { model, defeated } = withBattleChecks(createTableModel(lesson));
    const seenAt = new Map<string, RunnerOutput>();
    const handAtTurnEnd: number[] = [];

    const { out, trace } = await playLesson(lesson, model, {
      onOutput: (o) => {
        // The card preview never shows a card the learner cannot see.
        const preview = o.tutor?.preview;
        if (preview && preview.seat === OPPONENT) {
          const shown = model.cards().find((c) => c.homeSeat === OPPONENT && c.def.name === preview.name)!;
          expect(['hand', 'deck'], `${o.stepId}: ${preview.name}`).not.toContain(shown.zone);
        }
        // Tim points at the battle totals only while they are drawn.
        if (o.highlight?.kind === 'battleTotals') {
          expect(model.snapshot().battleState, o.stepId ?? '').toBe('active');
          expect(model.cards().some((c) => c.zone === 'battle'), o.stepId ?? '').toBe(true);
        }

        if (o.stepId === null || seenAt.has(o.stepId)) return;
        seenAt.set(o.stepId, o);

        // What Tim says has to be true of the table at that moment.
        if (o.stepId === 'welcome') {
          // "You start with eight cards."
          expect(hand(model, LEARNER)).toHaveLength(8);
          expect(hand(model, OPPONENT)).toHaveLength(8);
        }
        if (o.stepId === 'unblocked') {
          // "They have none to play this turn."
          expect(initiative(model)).toEqual({ kind: 'waiting-blocker' });
          expect(held(model, OPPONENT, 'Evil Character')).toEqual([]);
          expect(namesIn(model, 'territory', OPPONENT)).toEqual([]);
        }
        if (o.stepId === 'opp-draws') {
          // "They drew a Lost Soul."
          expect(namesIn(model, 'land-of-bondage', OPPONENT)).toHaveLength(2);
          expect(hand(model, OPPONENT)).toHaveLength(11);
        }
        if (o.stepId === 'numbers-1') {
          expect(initiative(model)).toEqual(losing(OPPONENT));
          // The opponent has no good enhancement to save Asahel with.
          expect(held(model, OPPONENT, 'GE')).toEqual([]);
        }
        if (o.stepId === 'attack-1') {
          // "Put Samson into battle, straight from your hand."
          expect(namesIn(model, 'hand', LEARNER)).toContain('Samson');
          expect(namesIn(model, 'territory', LEARNER)).toEqual([]);
        }
        if (o.stepId === 'block-1') {
          // "Put Egyptian Charioteers into battle, straight from your hand."
          expect(namesIn(model, 'hand', LEARNER)).toContain('Egyptian Charioteers');
        }
        if (o.stepId === 'attack-2') {
          // "This time Samson attacks from your territory."
          expect(namesIn(model, 'territory', LEARNER)).toContain('Samson');
          // Goliath then blocks from their hand: "You could not see him coming."
          expect(namesIn(model, 'hand', OPPONENT)).toContain('Goliath');
          const evilOut = model.cards().filter((c) => c.ownerSeat === OPPONENT && c.zone === 'territory' && c.def.type === 'Evil Character');
          expect(evilOut).toEqual([]);
        }
        if (o.stepId === 'opp-plays-2') {
          // Abishai attacks "straight from their hand".
          expect(namesIn(model, 'hand', OPPONENT)).toContain('Abishai');
        }
        if (o.stepId === 'turn-3') {
          // "You drew a Lost Soul ... and three new cards."
          expect(namesIn(model, 'land-of-bondage', LEARNER)).toHaveLength(3);
          expect(hand(model, LEARNER)).toHaveLength(9);
        }
        if (o.stepId === 'losing') {
          // "Right now Samson is losing." Strength is his only way back at this point.
          expect(initiative(model)).toEqual(losing(LEARNER));
          expect(held(model, LEARNER, 'GE').sort()).toEqual(['Honey from a Lion', 'Strength']);
        }
        if (o.stepId === 'numbers-2') {
          // "So now your opponent is losing, and they may play next."
          expect(initiative(model)).toEqual(losing(OPPONENT));
          expect(held(model, OPPONENT, 'EE')).toEqual(['Come and Fight']);
        }
        if (o.stepId === 'losing-again') {
          // "You are losing again, so you may play next."
          expect(initiative(model)).toEqual(losing(LEARNER));
        }
        if (o.stepId === 'numbers-3') {
          // "Your opponent is losing again, and has no black enhancement left to play."
          expect(initiative(model)).toEqual(losing(OPPONENT));
          expect(held(model, OPPONENT, 'EE')).toEqual([]);
        }
        if (o.stepId === 'read-ability') {
          // "A strength of 8 defeats every Evil Character you have."
          const evil = model.cards().filter((c) => c.ownerSeat === LEARNER && c.def.type === 'Evil Character' && (c.zone === 'hand' || c.zone === 'territory'));
          expect(evil.length).toBeGreaterThan(1);
          for (const c of evil) expect(Number(c.def.toughness), c.def.name).toBeLessThanOrEqual(8);
        }
        if (o.stepId === 'blocked') {
          // The blocker waits in a row of its own, clear of Samson.
          const at = (name: string) => model.cards().find((c) => c.ownerSeat === LEARNER && c.zone === 'territory' && c.def.name === name)!;
          expect(Number(at('Egyptian Charioteers').posY) - Number(at('Samson').posY)).toBeGreaterThan(0.25);
        }
        if (o.stepId === 'numbers-4') {
          // "One is Ruthless, an evil enhancement": the one evil enhancement the learner ever holds.
          expect(initiative(model)).toEqual(losing(LEARNER));
          expect(held(model, LEARNER, 'EE')).toEqual(['Ruthless']);
          expect(namesIn(model, 'hand', LEARNER)).toContain('Samuel');
        }
        if (o.stepId === 'numbers-5') {
          // "Now your opponent is losing", and Royal Parade is the one card that can help Abishai.
          expect(initiative(model)).toEqual(losing(OPPONENT));
          expect(held(model, OPPONENT, 'GE')).toEqual(['Royal Parade']);
        }
        if (o.stepId === 'lost') {
          // "You have no evil enhancement left. This battle is lost."
          expect(initiative(model)).toEqual(losing(LEARNER));
          expect(held(model, LEARNER, 'EE')).toEqual([]);
        }
        if (o.stepId === 'turn-5') expect(namesIn(model, 'hand', LEARNER)).toContain('Son of God');
        if (o.stepId === 'blocker-losing') {
          // "Your opponent is losing, so they have the initiative."
          expect(initiative(model)).toEqual(losing(OPPONENT));
          expect(held(model, OPPONENT, 'EE').sort()).toEqual(["Ishbibenob's Spear", 'No Blacksmiths in Israel']);
        }
        if (o.stepId === 'opp-enhances-4') {
          // "Still losing, so they play again": one enhancement was not enough.
          expect(initiative(model)).toEqual(losing(OPPONENT));
        }
        if (o.stepId === 'mutual') {
          // Both sides defeated; the opponent played last, so the learner may play, and has nothing.
          expect(initiative(model, OPPONENT)).toEqual({ kind: 'initiative', seat: String(LEARNER), reason: 'mutual-destruction' });
          expect(held(model, LEARNER, 'GE')).toEqual([]);
          expect(held(model, OPPONENT, 'EE')).toEqual([]);
        }
        if (o.stepId === 'why-dominant') {
          // "Three souls rescued, and one to go."
          expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(3);
        }
        if (o.stepId === 'take-soul') {
          // The one soul left is the one Son of God takes.
          expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual(['Lost Soul "Captive" [II Timothy 2:26]']);
        }

        // A hand is eight or fewer when its owner's turn ends.
        const step = lesson.steps.find((s) => s.id === o.stepId)!;
        const endsLearnerTurn = step.kind === 'do' && (step.allow.controls ?? []).includes('end-turn');
        if (endsLearnerTurn) handAtTurnEnd.push(hand(model, LEARNER).length);
        if (step.kind === 'opponent' && step.actions.some((a) => a.type === 'endTurn')) {
          // Read when the step begins: nothing it does before ending the turn adds to the hand.
          expect(hand(model, OPPONENT).length, o.stepId).toBeLessThanOrEqual(8);
        }
      },
    });

    expect(out.status).toBe('complete');
    expect(out.stepId).toBe('done');
    expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(4);
    expect(soulsRedeemed(model.snapshot(), OPPONENT)).toBe(1);
    expect(handAtTurnEnd).toEqual([7, 7]);

    // Every step was shown, in order: none was skipped because the table
    // already matched it, and none was reached out of turn.
    expect([...seenAt.keys()]).toEqual(lesson.steps.map((s) => s.id));
    // The script and the table never disagreed: nothing needed putting right.
    expect(trace.filter((t) => t.next.kind === 'repair')).toEqual([]);

    // Four battles were blocked; the first rescue was not. The last one took both characters.
    expect(defeated).toEqual(['Asahel', 'Goliath', "Pharaoh's Horsemen", 'Samson', 'Philistine Governors']);

    // Where everything ended up.
    expect(namesIn(model, 'land-of-redemption', LEARNER)).toEqual([
      'Lost Soul "Widow" [I Kings 17:12]',
      'Lost Soul "Lost Boy" [Ezekiel 34:12]',
      'Lost Soul "Prisoner" [Isaiah 42:7]',
      'Lost Soul "Captive" [II Timothy 2:26]',
    ]);
    expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual([]);
    expect(namesIn(model, 'land-of-bondage', LEARNER)).toHaveLength(2);
    expect(namesIn(model, 'territory', LEARNER).sort()).toEqual(['Egyptian Charioteers']);
    // A Dominant is discarded once it has been played, and enhancements after their battle.
    expect(namesIn(model, 'discard', LEARNER).sort()).toEqual([
      'Honey from a Lion', "Pharaoh's Horsemen", 'Ruthless', 'Samson', 'Son of God', 'Strength',
    ]);
    expect(namesIn(model, 'territory', OPPONENT).sort()).toEqual(['Abishai', 'Hushai', 'Joab']);
    expect(namesIn(model, 'discard', OPPONENT).sort()).toEqual([
      'Asahel', 'Come and Fight', 'Goliath', "Ishbibenob's Spear", 'No Blacksmiths in Israel', 'Philistine Governors', 'Royal Parade',
    ]);
    expect(namesIn(model, 'deck', LEARNER)).toEqual(UNDRAWN);
    expect(namesIn(model, 'deck', OPPONENT)).toEqual([
      'Lost Soul "Shepherds" [I Samuel 25:7]', 'Elhanan', 'Servants of Achish', 'The Twelve-Fingered Giant', 'Philistine Archer', 'Lahmi', 'Ishbibenob',
    ]);
    expect(model.snapshot()).toMatchObject({ turnSeat: LEARNER, battleState: '' });
  });

  it('deals the opening the first turn needs', () => {
    const model = createTableModel(lesson);
    expect(namesIn(model, 'hand', LEARNER)).toEqual([
      'Samson', 'Gideon', 'Jephthah, the Rash', 'Tola', 'Strength', 'Egyptian Charioteers', "Pharaoh's Horsemen", "Pharaoh's Butler",
    ]);
    expect(hand(model, OPPONENT)).toHaveLength(8);
    expect(namesIn(model, 'land-of-bondage', LEARNER)).toHaveLength(2);
    expect(namesIn(model, 'land-of-bondage', OPPONENT)).toHaveLength(2);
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
    expect(phaseAt.get('attack-1')).toBe('battle');
    // The server moves on to discard when a battle ends in the battle phase.
    expect(phaseAt.get('end-turn-1')).toBe('discard');
    expect(phaseAt.get('opp-draws')).toBe('draw');
    expect(phaseAt.get('block-1')).toBe('battle');
    expect(phaseAt.get('turn-3')).toBe('draw');
    expect(phaseAt.get('play-strength')).toBe('battle');
    expect(phaseAt.get('play-second')).toBe('battle');
    expect(phaseAt.get('use-ability')).toBe('battle');
    expect(phaseAt.get('give-soul')).toBe('battle');
    expect(phaseAt.get('turn-5')).toBe('draw');
    expect(phaseAt.get('attack-3')).toBe('battle');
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
    // Every do step puts its stray card back, except the one where drawing is the move.
    expect(repairs).toBe(lesson.steps.filter((s) => s.kind === 'do' && !s.draws).length);
    expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(4);
    expect(namesIn(model, 'deck', LEARNER)).toEqual(UNDRAWN);
  });

  it('puts a card back when the learner draws one more than the ability says', async () => {
    const model = createTableModel(lesson);
    let extraDrawn = false;
    const { out, trace } = await playLesson(lesson, model, {
      onOutput: (o) => {
        // Just after the ability step is done, one draw too many.
        if (o.stepId === 'numbers-4' && !extraDrawn) {
          extraDrawn = true;
          model.draw(LEARNER, 1);
        }
      },
    });
    expect(extraDrawn).toBe(true);
    expect(out.status).toBe('complete');
    expect(trace.filter((t) => t.next.kind === 'repair').length).toBeGreaterThan(0);
    expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(4);
    expect(namesIn(model, 'deck', LEARNER)).toEqual(UNDRAWN);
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
