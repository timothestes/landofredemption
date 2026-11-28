// Plays the first-battle lesson from the deal to the completion screen against
// the in-memory table model, doing each thing Tim asks for and letting the
// script play the opponent. This is the test that catches a deck order that
// does not match the steps.

import { describe, expect, it } from 'vitest';
import { expectedDeck, soulsRedeemed, type RunnerOutput } from '../../../runner/lessonRunner';
import { createTableModel, type TableModel } from '../../../runner/tableModel';
import { battleLayoutProblems, initiative, losing, territoryRowProblems, withBattleChecks } from '../../../runner/__tests__/battleChecks';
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

describe('first-battle lesson: the whole script', () => {
  it('reaches the completion screen with four souls rescued', async () => {
    // Every character that leaves a battle in this lesson is beaten by the
    // numbers: no step says an ability took one out, so the check allows none.
    expect(lesson.steps.filter((s) => s.leavesBattleByAbility).map((s) => s.id)).toEqual([]);
    const { model, see, defeated, byAbility, problems } = withBattleChecks(lesson, createTableModel(lesson));
    const seenAt = new Map<string, RunnerOutput>();
    const handAtTurnEnd: number[] = [];

    const { out, trace } = await playLesson(lesson, model, {
      onOutput: (o) => {
        see(o);
        // The card preview never shows a card the learner cannot see.
        const preview = o.tutor?.preview;
        if (preview && preview.seat === OPPONENT) {
          const shown = model.cards().find((c) => c.homeSeat === OPPONENT && c.def.name === preview.name)!;
          expect(['hand', 'deck'], `${o.stepId}: ${preview.name}`).not.toContain(shown.zone);
        }
        // Tim points at the battle totals, and at the banner that says who has
        // the initiative, only while they are drawn.
        if (o.highlight?.kind === 'battleTotals' || o.highlight?.kind === 'battleBanner') {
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
        if (o.stepId === 'opp-attacks-2') {
          // The opponent's Evil Character is in a row of its own: behind its
          // Heroes, and to the side of every one of them, so none is covered.
          const theirs = model.cards().filter((c) => c.ownerSeat === OPPONENT && c.zone === 'territory');
          const governors = theirs.find((c) => c.def.name === 'Philistine Governors')!;
          const heroes = theirs.filter((c) => c.def.type === 'Hero');
          expect(heroes.map((c) => c.def.name).sort()).toEqual(['Hushai', 'Joab']);
          for (const hero of heroes) {
            expect(Number(governors.posY) - Number(hero.posY), hero.def.name).toBeGreaterThan(0.25);
            // A card is about 0.066 of the territory's width on a desktop.
            expect(Math.abs(Number(governors.posX) - Number(hero.posX)), hero.def.name).toBeGreaterThan(0.07);
          }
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

    expect(problems).toEqual([]);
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
    expect(byAbility).toEqual([]);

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

  // The site owner (2026-11-28): an enhancement stacks on its character, "on
  // the same axis, but slightly offset", wherever the learner lets go of it.
  it('lays every battle out in order when the learner lets go of each card by hand', async () => {
    const model = createTableModel(lesson);
    const third = model.snapshot().battleCardRelW / 3;
    const card = (name: string) => model.cards().find((c) => c.def.name === name)!;
    /** How far out from `host` the card lies, in thirds of a card, and whether it is drawn over it. */
    const liesOn = (name: string, host: string) => ({
      thirds: Math.round(((parseFloat(card(name).posX) - parseFloat(card(host).posX)) / third) * 100) / 100,
      level: card(name).posY === card(host).posY,
      onTop: card(name).zoneIndex > card(host).zoneIndex,
    });
    const untidy: string[] = [];
    const seen = new Set<string | null>();

    const { out, trace } = await playLesson(lesson, model, {
      byHand: true,
      onOutput: (o) => {
        // A repair is the lesson about to tidy a card. At every other moment the table is in order.
        if (o.next.kind !== 'repair') untidy.push(...battleLayoutProblems(model).map((p) => `${o.stepId}: ${p}`));
        // From the step that says how players keep their territory, the
        // table agrees with it whenever nothing is on its way somewhere.
        if (seen.has('blocked') && (o.next.kind === 'wait' || o.next.kind === 'linger')) {
          untidy.push(...territoryRowProblems(model, LEARNER, { hero: 0.05, evil: 0.45 }).map((p) => `${o.stepId}: ${p}`));
          untidy.push(...territoryRowProblems(model, OPPONENT, { hero: 0.3, evil: 0.63 }).map((p) => `${o.stepId}: ${p}`));
        }
        if (seen.has(o.stepId)) return;
        seen.add(o.stepId);
        if (o.stepId === 'numbers-2') {
          // Samson in the first place, and Strength on him.
          expect([card('Samson').posX, card('Samson').posY]).toEqual(['0.6', '0.2']);
          expect(liesOn('Strength', 'Samson')).toEqual({ thirds: 1, level: true, onTop: true });
        }
        if (o.stepId === 'losing-again') {
          // The opponent's side is the same rule, in its own coordinates.
          expect([card('Goliath').posX, card('Goliath').posY]).toEqual(['0.6', '0.2']);
          expect(liesOn('Come and Fight', 'Goliath')).toEqual({ thirds: 1, level: true, onTop: true });
        }
        if (o.stepId === 'numbers-3') {
          expect(liesOn('Strength', 'Samson')).toEqual({ thirds: 1, level: true, onTop: true });
          expect(liesOn('Honey from a Lion', 'Samson')).toEqual({ thirds: 2, level: true, onTop: true });
          expect(liesOn('Honey from a Lion', 'Strength')).toMatchObject({ thirds: 1, onTop: true });
        }
        if (o.stepId === 'mutual') {
          // Two enhancements on the Governors, one beyond the other.
          expect(liesOn("Ishbibenob's Spear", 'Philistine Governors')).toEqual({ thirds: 1, level: true, onTop: true });
          expect(liesOn('No Blacksmiths in Israel', 'Philistine Governors')).toEqual({ thirds: 2, level: true, onTop: true });
        }
      },
    });

    expect(out.status).toBe('complete');
    expect(untidy).toEqual([]);
    // One slide for each card the learner put into battle, without a word, and nothing else put right.
    const repairs = trace.filter((t) => t.next.kind === 'repair');
    expect(repairs.map((t) => t.stepId)).toEqual(
      lesson.steps.filter((s) => s.kind === 'do' && s.expect.some((e) => e.type === 'cardInBattle')).map((s) => s.id),
    );
    for (const t of repairs) {
      expect(t.next, t.stepId ?? '').toMatchObject({ silent: true, repairs: [{ type: 'returnCard', toZone: 'battle' }] });
      expect(t.progress.missCount, t.stepId ?? '').toBe(0);
    }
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
