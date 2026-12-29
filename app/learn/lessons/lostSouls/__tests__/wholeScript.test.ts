// Plays the Lost Souls lesson from the deal to the completion screen against
// the in-memory table model, doing each thing BaboonyTim asks for and letting
// the script play the opponent and act out the abilities. This is the test
// that catches a deck order that does not match the steps, and a line of his
// that the table does not bear out.

import { describe, expect, it } from 'vitest';
import { expectedDeck, findCard, noteMiss, runLesson, soulsRedeemed, type RunnerOutput } from '../../../runner/lessonRunner';
import { SOUL_TOKEN_NAME } from '../../../runner/repeatedNames';
import { createTableModel, type ModelCard, type TableModel } from '../../../runner/tableModel';
import { battleLayoutProblems, initiative, losing, territoryRowProblems, withBattleChecks } from '../../../runner/__tests__/battleChecks';
import { playLesson } from '../../../runner/__tests__/playLesson';
import type { CardRef, Seat } from '../../types';
import { lostSoulsLesson as lesson } from '../lesson';

const LEARNER: Seat = lesson.learnerSeat;
const OPPONENT: Seat = LEARNER === 0 ? 1 : 0;

const mine = (name: string): CardRef => ({ seat: LEARNER, name });
const theirs = (name: string): CardRef => ({ seat: OPPONENT, name });

const namesIn = (model: TableModel, zone: string, seat: Seat) =>
  model.cards().filter((c) => c.zone === zone && c.ownerSeat === seat).sort((a, b) => a.zoneIndex - b.zoneIndex).map((c) => c.def.name);
const hand = (model: TableModel, seat: Seat) => model.cards().filter((c) => c.zone === 'hand' && c.ownerSeat === seat);
const held = (model: TableModel, seat: Seat, type: string) => hand(model, seat).filter((c) => c.def.type === type).map((c) => c.def.name);
const at = (model: TableModel, ref: CardRef) => findCard(model.snapshot(), ref)!;
/** Evil Characters a seat could block with: in its hand or its territory. */
const blockers = (model: TableModel, seat: Seat): ModelCard[] =>
  model.cards().filter((c) => (c.zone === 'hand' || c.zone === 'territory') && c.ownerSeat === seat && c.def.type === 'Evil Character');

/** Each side's numbers added up, as the foot of the battle zone shows them: the learner's, then the opponent's. */
function totals(model: TableModel): string {
  const side = (seat: Seat) => {
    const inBattle = model.cards().filter((c) => c.zone === 'battle' && c.ownerSeat === seat);
    const sum = (key: 'strength' | 'toughness') => inBattle.reduce((n, c) => n + Number(c.def[key]), 0);
    return `${sum('strength')}/${sum('toughness')}`;
  };
  return `${side(LEARNER)} v ${side(OPPONENT)}`;
}

const NOT_BY_MIGHT = 'Lost Soul "Not by Might" [Zechariah 4:6]';
const PRISONER = 'Lost Soul "Prisoner" [Isaiah 42:7]';
const HUNGRY = 'Lost Soul "Hungry" [Luke 15:16]';
const ALONE = 'Lost Soul "Alone" [Ecclesiastes 4:10]';
const HARDENED = 'Lost Soul "Hardened" [Hebrews 3:15]';
const LOST_BOY = 'Lost Soul "Lost Boy" [Ezekiel 34:12]';
const LEARNER_DECK_LEFT = ['Samson', 'Egyptian Soothsayers', 'Egyptian Harvesters'];
const OPPONENT_DECK_LEFT = ['Lahmi', 'Goliath', 'Ishbibenob'];

describe('Lost Souls lesson: the whole script', () => {
  it('reaches the completion screen with four souls rescued', async () => {
    const { model, see, defeated, byAbility, problems } = withBattleChecks(lesson, createTableModel(lesson));
    const seenAt = new Map<string, RunnerOutput>();
    const handAtTurnEnd: number[] = [];
    const opponentHandAtTurnEnd: number[] = [];
    let mostOnOneSide = 0;

    const { out, trace } = await playLesson(lesson, model, {
      onOutput: (o) => {
        see(o);
        // The card preview never shows a card the learner cannot see.
        const preview = o.tutor?.preview;
        if (preview) {
          const shown = at(model, preview);
          expect(shown, `${o.stepId}: ${preview.name}`).toBeDefined();
          expect(shown.zone, `${o.stepId}: ${preview.name}`).not.toBe('deck');
          if (shown.ownerSeat === OPPONENT) expect(shown.zone, `${o.stepId}: ${preview.name}`).not.toBe('hand');
        }
        if (o.highlight?.kind === 'battleTotals') {
          expect(model.snapshot().battleState, o.stepId ?? '').toBe('active');
          expect(model.cards().some((c) => c.zone === 'battle'), o.stepId ?? '').toBe(true);
        }
        if (o.highlight?.kind === 'battleBanner') expect(model.snapshot().battleState, o.stepId ?? '').toBe('active');
        for (const seat of [LEARNER, OPPONENT]) {
          const side = model.cards().filter((c) => c.zone === 'battle' && c.ownerSeat === seat && c.attachedTo === '');
          mostOnOneSide = Math.max(mostOnOneSide, side.length);
        }
        // Every turn: no Dominant in their hand, and only Son of God in the
        // learner's until Harvest Time is drawn on turn 5.
        expect(held(model, OPPONENT, 'Dominant'), o.stepId ?? '').toEqual([]);

        if (o.stepId === null || seenAt.has(o.stepId)) return;
        seenAt.set(o.stepId, o);
        const id = o.stepId;
        const turn5 = seenAt.has('turn-5');
        if (!turn5) expect(held(model, LEARNER, 'Dominant'), id).toEqual(['Son of God']);

        // What BaboonyTim says has to be true of the table at that moment.
        if (id === 'welcome') {
          expect(hand(model, LEARNER)).toHaveLength(8);
          expect(hand(model, OPPONENT)).toHaveLength(8);
          // Turn 1: Honey from a Lion is the learner's only good enhancement.
          expect(held(model, LEARNER, 'GE')).toEqual(['Honey from a Lion']);
          // Philistine Archer is their only Evil Character, and they hold no enhancement.
          expect(held(model, OPPONENT, 'Evil Character')).toEqual(['Philistine Archer']);
          expect([...held(model, OPPONENT, 'EE'), ...held(model, OPPONENT, 'GE')]).toEqual([]);
          expect(namesIn(model, 'land-of-bondage', LEARNER)).toEqual([NOT_BY_MIGHT, PRISONER]);
        }
        if (id === 'empty') expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual([]);
        if (id === 'search-rule') {
          // Samuel's search took Lost Boy from deep in their deck.
          expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual([LOST_BOY]);
          expect(namesIn(model, 'deck', OPPONENT)).not.toContain(LOST_BOY);
        }
        if (id === 'numbers-1') {
          expect(totals(model)).toBe('4/4 v 3/5');
          // A stalemate in which they played last (the block): the initiative is the learner's.
          expect(initiative(model, OPPONENT)).toEqual({ kind: 'initiative', seat: String(LEARNER), reason: 'stalemate' });
        }
        if (id === 'numbers-honey') {
          expect(totals(model)).toBe('6/6 v 3/5');
          expect(initiative(model)).toEqual(losing(OPPONENT));
          // "They have nothing to play."
          expect([...held(model, OPPONENT, 'EE'), ...held(model, OPPONENT, 'GE')]).toEqual([]);
        }
        if (id === 'no-block-2') {
          expect(totals(model)).toBe('0/0 v 8/8');
          // Turn 2: Butler is the learner's only Evil Character, and no evil enhancement.
          expect(held(model, LEARNER, 'Evil Character')).toEqual(["Pharaoh's Butler"]);
          expect(held(model, LEARNER, 'EE')).toEqual([]);
          expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual([ALONE]);
          expect(namesIn(model, 'territory', OPPONENT)).toEqual(['Joshua']);
        }
        if (id === 'read-not-by-might') {
          expect(model.snapshot().battleState).toBe('awaiting-soul');
          expect(namesIn(model, 'land-of-bondage', LEARNER)).toEqual([NOT_BY_MIGHT, PRISONER]);
        }
        if (id === 'turn-3') {
          // Hungry came up in the draw and was replaced.
          expect(namesIn(model, 'land-of-bondage', LEARNER)).toEqual([NOT_BY_MIGHT, HUNGRY]);
          expect(hand(model, LEARNER).map((c) => c.def.name)).toEqual(expect.arrayContaining(['Jephthah, the Rash', 'Sold into Egypt', 'Strength']));
          expect(hand(model, LEARNER).map((c) => c.def.name)).not.toContain('The Sword of Gideon');
        }
        if (id === 'read-alone') {
          expect(held(model, LEARNER, 'GE').sort()).toEqual(['Strength', 'The Sword of Gideon']);
          // Turn 3: their only soul is Alone, and the Charioteers their only blocker.
          expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual([ALONE]);
          expect(blockers(model, OPPONENT).map((c) => c.def.name)).toEqual(['Philistine Charioteers']);
        }
        if (id === 'band-total-3') expect(totals(model)).toBe('9/9 v 0/0');
        if (id === 'numbers-3') {
          expect(totals(model)).toBe('9/9 v 6/8');
          expect(initiative(model)).toEqual(losing(OPPONENT));
        }
        if (id === 'numbers-boost-3') {
          expect(totals(model)).toBe('9/9 v 10/10');
          expect(initiative(model)).toEqual(losing(LEARNER));
          // "Either one would win this battle right now."
          for (const name of ['Strength', 'The Sword of Gideon']) {
            const c = hand(model, LEARNER).find((x) => x.def.name === name)!.def;
            expect(9 + Number(c.strength), name).toBeGreaterThanOrEqual(10);
            expect(9 + Number(c.toughness), name).toBeGreaterThan(10);
          }
        }
        if (id === 'play-strength-3') expect(held(model, OPPONENT, 'EE')).toEqual(['Displeased Philistines']);
        if (id === 'numbers-strength-3') {
          expect(totals(model)).toBe('13/13 v 10/10');
          expect(initiative(model)).toEqual(losing(OPPONENT));
        }
        if (id === 'one-chance-3') expect(held(model, LEARNER, 'GE')).toEqual(['The Sword of Gideon']);
        if (id === 'why-save-3') {
          expect(totals(model)).toBe('15/15 v 11/15');
          expect(initiative(model)).toEqual(losing(OPPONENT));
          expect(at(model, theirs('Displeased Philistines')).note).toBe('Negated');
        }
        if (id === 'win-3') expect(held(model, OPPONENT, 'EE')).toEqual([]);
        if (id === 'keep-sword-3') expect(at(model, mine('The Sword of Gideon')).attachedTo).toBe(at(model, mine('Gideon')).id);
        if (id === 'characters-down-3') expect(hand(model, LEARNER)).toHaveLength(6);
        if (id === 'your-souls-4') {
          // Turn 4: Butler is the only Evil Character, Sold into Egypt the only evil enhancement.
          expect(held(model, LEARNER, 'Evil Character')).toEqual(["Pharaoh's Butler"]);
          expect(held(model, LEARNER, 'EE')).toEqual(['Sold into Egypt']);
          // The opponent holds no enhancement: both were played on turn 3.
          expect(held(model, OPPONENT, 'EE')).toEqual([]);
          expect(held(model, OPPONENT, 'GE')).toEqual([]);
          expect(namesIn(model, 'land-of-bondage', LEARNER)).toEqual([NOT_BY_MIGHT, HUNGRY]);
          expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual([HARDENED]);
          expect(totals(model)).toBe('0/0 v 8/8');
        }
        if (id === 'read-capture') {
          // Gideon's 300 are the smallest Hero in play.
          const heroes = model.cards().filter((c) => c.zone === 'territory' && c.ownerSeat === LEARNER && c.def.type === 'Hero');
          const smallest = [...heroes].sort((a, b) => Number(a.def.strength) - Number(b.def.strength))[0];
          expect(smallest.def.name).toBe("Gideon's 300");
          expect(heroes.map((c) => c.def.name).sort()).toEqual(['Gideon', "Gideon's 300", 'Samuel']);
        }
        if (id === 'captured') expect(namesIn(model, 'land-of-bondage', LEARNER)).toEqual([NOT_BY_MIGHT, HUNGRY, "Gideon's 300"]);
        if (id === 'discard-butler') {
          expect(totals(model)).toBe('1/2 v 8/8');
          expect(initiative(model)).toEqual(losing(LEARNER));
        }
        if (id === 'opp-ends-4') {
          // Protected, so Caleb rescued nobody.
          expect(model.snapshot().battleState).toBe('');
          expect(soulsRedeemed(model.snapshot(), OPPONENT)).toBe(1);
          expect(namesIn(model, 'land-of-bondage', LEARNER)).toHaveLength(3);
          expect(namesIn(model, 'discard', LEARNER)).toEqual(expect.arrayContaining(["Pharaoh's Butler", 'Sold into Egypt']));
        }
        if (id === 'turn-5') {
          expect(held(model, LEARNER, 'Dominant').sort()).toEqual(['Harvest Time', 'Son of God']);
          // Turn 5: their only soul is Hardened, and Pharaoh their only Evil Character with an ability.
          expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual([HARDENED]);
          expect(blockers(model, OPPONENT).filter((c) => c.def.ability !== '').map((c) => c.def.name)).toEqual(['Pharaoh, Hard Hearted']);
          expect(held(model, LEARNER, 'GE').sort()).toEqual(['Jawbone of a Donkey', "Samson's Strength"]);
          expect([...held(model, OPPONENT, 'EE'), ...held(model, OPPONENT, 'GE')]).toEqual([]);
        }
        if (id === 'read-pharaoh') expect(totals(model)).toBe('8/8 v 6/6');
        if (id === 'protection-gone') {
          expect(totals(model)).toBe('11/10 v 6/6');
          expect(initiative(model)).toEqual(losing(OPPONENT));
          expect(at(model, theirs('Pharaoh, Hard Hearted')).note).toBe('Negated');
        }
        if (id === 'attack-5') {
          // Three tokens in each Land of Bondage, and Harvest Time discarded.
          expect(namesIn(model, 'land-of-bondage', OPPONENT).filter((n) => n === SOUL_TOKEN_NAME)).toHaveLength(3);
          expect(namesIn(model, 'land-of-bondage', LEARNER).filter((n) => n === SOUL_TOKEN_NAME)).toHaveLength(3);
          expect(namesIn(model, 'discard', LEARNER)).toContain('Harvest Time');
        }
        if (id === 'any-phase') {
          expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(3);
          // They kept Hardened.
          expect(namesIn(model, 'land-of-bondage', OPPONENT).sort()).toEqual([HARDENED, SOUL_TOKEN_NAME, SOUL_TOKEN_NAME].sort());
        }

        // Hands at the end of each turn.
        if (id.startsWith('end-turn-')) handAtTurnEnd.push(hand(model, LEARNER).length);
        if (id.startsWith('opp-ends-')) opponentHandAtTurnEnd.push(hand(model, OPPONENT).length);
      },
    });

    expect(problems).toEqual([]);
    expect(out.status).toBe('complete');
    expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(4);
    expect(soulsRedeemed(model.snapshot(), OPPONENT)).toBe(1);
    expect(handAtTurnEnd).toEqual([6, 6]);
    expect(hand(model, LEARNER)).toHaveLength(4);
    expect(opponentHandAtTurnEnd).toEqual([8, 6]);
    expect(mostOnOneSide).toBe(4);

    // Every step was shown, in order, and nothing needed putting right. The
    // test learner, like the dev fast-forward, places Lost Boy straight from
    // their deck, which passes Samuel's menu step and the window step at once.
    expect([...seenAt.keys()]).toEqual(lesson.steps.map((s) => s.id).filter((id) => id !== 'find-soul'));
    expect(trace.filter((t) => t.next.kind === 'repair')).toEqual([]);

    expect(defeated).toEqual(['Philistine Archer', 'Philistine Charioteers', "Pharaoh's Butler", 'Pharaoh, Hard Hearted']);
    expect(byAbility).toEqual([]);

    expect(namesIn(model, 'land-of-redemption', LEARNER)).toEqual([LOST_BOY, ALONE, SOUL_TOKEN_NAME, SOUL_TOKEN_NAME]);
    expect(namesIn(model, 'land-of-redemption', OPPONENT)).toEqual([PRISONER]);
    expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual([HARDENED, SOUL_TOKEN_NAME]);
    expect(namesIn(model, 'land-of-bondage', LEARNER)).toEqual([NOT_BY_MIGHT, HUNGRY, "Gideon's 300", SOUL_TOKEN_NAME, SOUL_TOKEN_NAME, SOUL_TOKEN_NAME]);
    expect(model.cards().filter((c) => c.def.type === 'Dominant' && c.zone !== 'discard').map((c) => c.def.name)).toEqual([]);
    expect(namesIn(model, 'deck', LEARNER)).toEqual(LEARNER_DECK_LEFT);
    expect(namesIn(model, 'deck', OPPONENT)).toEqual(OPPONENT_DECK_LEFT);
    expect(model.snapshot()).toMatchObject({ turnSeat: LEARNER, battleState: '' });
  });

  it('lays every battle and territory out in order when the learner lets go of each card by hand', async () => {
    const model = createTableModel(lesson);
    const untidy: string[] = [];
    const { out } = await playLesson(lesson, model, {
      byHand: true,
      onOutput: (o) => {
        if (o.next.kind !== 'repair') untidy.push(...battleLayoutProblems(model).map((p) => `${o.stepId}: ${p}`));
        if (o.next.kind === 'wait' || o.next.kind === 'linger') {
          untidy.push(...territoryRowProblems(model, LEARNER).map((p) => `${o.stepId}: ${p}`));
          untidy.push(...territoryRowProblems(model, OPPONENT).map((p) => `${o.stepId}: ${p}`));
        }
      },
    });
    expect(out.status).toBe('complete');
    expect(untidy).toEqual([]);
  });

  it('keeps the turn bar on the phase each part of the turn is in', async () => {
    const model = createTableModel(lesson);
    const phaseAt = new Map<string, string>();
    await playLesson(lesson, model, {
      onOutput: (o) => {
        if (o.stepId && o.next.kind === 'wait' && !phaseAt.has(o.stepId)) phaseAt.set(o.stepId, model.snapshot().phase);
      },
    });
    expect(phaseAt.get('welcome')).toBe('draw');
    expect(phaseAt.get('play-honey')).toBe('battle');
    expect(phaseAt.get('give-soul')).toBe('battle');
    expect(phaseAt.get('hungry-draw')).toBe('draw');
    expect(phaseAt.get('capture')).toBe('battle');
    expect(phaseAt.get('play-harvest')).toBe('preparation');
    expect(phaseAt.get('take-soul-4')).toBe('discard');
  });

  it('answers a try at Not by Might in the chooser, and at Hardened for Son of God, with their own lines', async () => {
    const reachedAt = async (stepId: string) => {
      const model = createTableModel(lesson);
      let reached: RunnerOutput | null = null;
      class Stop extends Error {}
      await playLesson(lesson, model, {
        onOutput: (o) => {
          if (o.stepId === stepId && o.next.kind === 'wait') {
            reached = o;
            throw new Stop();
          }
        },
      }).catch((e) => {
        if (!(e instanceof Stop)) throw e;
      });
      if (!reached) throw new Error(`never reached ${stepId}`);
      return { model, out: reached as RunnerOutput };
    };

    const give = await reachedAt('give-soul');
    expect(give.out.gate.souls).toEqual([at(give.model, mine(PRISONER)).id]);
    const triedMight = runLesson(lesson, noteMiss(give.out.progress, at(give.model, mine(NOT_BY_MIGHT)).id), give.model.snapshot());
    expect(triedMight.tutor!.text).toBe("Caleb's strength 8 is 7 or more, so he can't take Not by Might. Give up Prisoner.");

    const take = await reachedAt('take-soul-4');
    // Either token left will do, and Hardened is not offered.
    const offered = take.out.gate.moves.map((m) => m.cardId).sort();
    expect(offered).toEqual([at(take.model, theirs(`${SOUL_TOKEN_NAME} #2`)).id, at(take.model, theirs(`${SOUL_TOKEN_NAME} #3`)).id].sort());
    const hardened = at(take.model, theirs(HARDENED)).id;
    expect(offered).not.toContain(hardened);
    const triedHardened = runLesson(lesson, noteMiss(take.out.progress, hardened), take.model.snapshot());
    expect(triedHardened.tutor!.text).toBe("Hardened can't be negated, so Son of God can't take it. Take one of their tokens.");
  });

  it('still finishes when the learner draws a stray card before every step', async () => {
    const model = createTableModel(lesson);
    const { out } = await playLesson(lesson, model, {
      fumble: (o) => {
        expect(namesIn(model, 'deck', LEARNER), o.stepId ?? '').toEqual(expectedDeck(lesson, o.progress.stepIndex, LEARNER));
        model.draw(LEARNER, 1);
      },
    });
    expect(out.status).toBe('complete');
    expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(4);
    expect(namesIn(model, 'deck', LEARNER)).toEqual(LEARNER_DECK_LEFT);
  });

  // The Discard Phase step on turn 3 is optional: played the other way, a
  // Hero goes down, and every line after it is still true.
  it('plays through as well when the learner puts a Hero in territory in the Discard Phase', async () => {
    const model = createTableModel(lesson);
    let smallestAtCapture = '';
    const { out } = await playLesson(lesson, model, {
      takeOptional: true,
      onOutput: (o) => {
        if (o.stepId !== 'read-capture' || smallestAtCapture) return;
        const heroes = model.cards().filter((c) => c.zone === 'territory' && c.ownerSeat === LEARNER && c.def.type === 'Hero');
        smallestAtCapture = [...heroes].sort((a, b) => Number(a.def.strength) - Number(b.def.strength))[0].def.name;
      },
    });
    expect(out.status).toBe('complete');
    expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(4);
    expect(namesIn(model, 'territory', LEARNER)).toContain('Jephthah, the Rash');
    // "Choose your smallest Hero in play: Gideon's 300, 3 / 3."
    expect(smallestAtCapture).toBe("Gideon's 300");
  });

  it('stops, rather than hangs, when the game server refuses to make a token', async () => {
    const model = createTableModel(lesson);
    const { out } = await playLesson(lesson, model, {
      reducers: { ...model, spawnLostSoul: () => Promise.reject(new Error('Game is not in playing state')) },
    });
    expect(out.status).toBe('stopped');
    expect(out.stepId).toBe('harvest-tokens');
  });
});
