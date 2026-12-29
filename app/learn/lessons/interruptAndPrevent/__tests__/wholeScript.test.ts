// Plays the interrupt-and-prevent lesson from the deal to the completion
// screen against the in-memory table model, doing each thing BaboonyTim asks
// for and letting the script play the opponent and act out the abilities. This
// is the test that catches a deck order that does not match the steps, and a
// line of his that the table does not bear out.

import { describe, expect, it } from 'vitest';
import { expectedDeck, findCard, noteMiss, runLesson, soulsRedeemed, type RunnerOutput } from '../../../runner/lessonRunner';
import { createTableModel, type TableModel } from '../../../runner/tableModel';
import { battleLayoutProblems, initiative, losing, territoryRowProblems, withBattleChecks } from '../../../runner/__tests__/battleChecks';
import { playLesson } from '../../../runner/__tests__/playLesson';
import type { CardRef, Seat } from '../../types';
import { interruptAndPreventLesson as lesson } from '../lesson';

const LEARNER: Seat = lesson.learnerSeat;
const OPPONENT: Seat = LEARNER === 0 ? 1 : 0;

const mine = (name: string): CardRef => ({ seat: LEARNER, name });
const theirs = (name: string): CardRef => ({ seat: OPPONENT, name });

const namesIn = (model: TableModel, zone: string, seat: Seat) =>
  model.cards().filter((c) => c.zone === zone && c.ownerSeat === seat).sort((a, b) => a.zoneIndex - b.zoneIndex).map((c) => c.def.name);
const hand = (model: TableModel, seat: Seat) => model.cards().filter((c) => c.zone === 'hand' && c.ownerSeat === seat);
const held = (model: TableModel, seat: Seat, type: string) => hand(model, seat).filter((c) => c.def.type === type).map((c) => c.def.name);
const at = (model: TableModel, ref: CardRef) => findCard(model.snapshot(), ref)!;

/** Each side's numbers added up, as the foot of the battle zone shows them: the learner's, then the opponent's. */
function totals(model: TableModel): string {
  const side = (seat: Seat) => {
    const inBattle = model.cards().filter((c) => c.zone === 'battle' && c.ownerSeat === seat);
    const sum = (key: 'strength' | 'toughness') => inBattle.reduce((n, c) => n + Number(c.def[key]), 0);
    return `${sum('strength')}/${sum('toughness')}`;
  };
  return `${side(LEARNER)} v ${side(OPPONENT)}`;
}

const LEARNER_DECK_LEFT = ['Egyptian Soothsayers', "Samson's Strength"];
const OPPONENT_DECK_LEFT = ['Lahmi', 'Ishbibenob', 'Abishai', 'Benaiah'];

describe('interrupt-and-prevent lesson: the whole script', () => {
  it('reaches the completion screen with four souls rescued', async () => {
    const { model, see, defeated, byAbility, problems } = withBattleChecks(lesson, createTableModel(lesson));
    const seenAt = new Map<string, RunnerOutput>();
    const handAtTurnEnd: number[] = [];
    const opponentHandAtTurnEnd: number[] = [];
    const bannerAt = new Map<string, Set<string | null>>();
    let mostOnOneSide = 0;

    const { out, trace } = await playLesson(lesson, model, {
      onOutput: (o) => {
        see(o);
        // The card preview never shows a card the learner cannot see.
        const preview = o.tutor?.preview;
        if (preview) {
          const shown = at(model, preview);
          expect(shown.zone, `${o.stepId}: ${preview.name}`).not.toBe('deck');
          if (shown.ownerSeat === OPPONENT) expect(shown.zone, `${o.stepId}: ${preview.name}`).not.toBe('hand');
        }
        if (o.highlight?.kind === 'battleTotals') {
          expect(model.snapshot().battleState, o.stepId ?? '').toBe('active');
          expect(model.cards().some((c) => c.zone === 'battle'), o.stepId ?? '').toBe(true);
        }
        if (o.highlight?.kind === 'battleBanner') expect(model.snapshot().battleState, o.stepId ?? '').toBe('active');
        if (o.stepId) bannerAt.set(o.stepId, new Set([...(bannerAt.get(o.stepId) ?? []), o.banner]));
        for (const seat of [LEARNER, OPPONENT]) {
          const side = model.cards().filter((c) => c.zone === 'battle' && c.ownerSeat === seat && c.attachedTo === '');
          mostOnOneSide = Math.max(mostOnOneSide, side.length);
        }

        if (o.stepId === null || seenAt.has(o.stepId)) return;
        seenAt.set(o.stepId, o);
        const id = o.stepId;

        // What BaboonyTim says has to be true of the table at that moment.
        if (id === 'welcome') {
          expect(hand(model, LEARNER)).toHaveLength(8);
          expect(hand(model, OPPONENT)).toHaveLength(8);
          // Turn 1: no Dagger for the learner, and Sword the opponent's only black enhancement.
          expect(namesIn(model, 'hand', LEARNER)).not.toContain("Ehud's Dagger");
          expect(held(model, LEARNER, 'GE').sort()).toEqual(['Prayer at Mizpeh', 'Strength']);
          expect(held(model, OPPONENT, 'EE')).toEqual(['Sword']);
        }
        if (id === 'numbers-1') {
          expect(totals(model)).toBe('10/10 v 12/12');
          expect(initiative(model)).toEqual(losing(LEARNER));
        }
        if (id === 'numbers-prevent') {
          expect(totals(model)).toBe('12/13 v 12/12');
          expect(initiative(model)).toEqual(losing(OPPONENT));
        }
        if (id === 'prevented-stays') {
          expect(totals(model)).toBe('12/13 v 15/16');
          expect(at(model, theirs('Sword')).note).toBe('Prevented');
          expect(initiative(model)).toEqual(losing(LEARNER));
        }
        if (id === 'numbers-strength') {
          expect(totals(model)).toBe('16/17 v 15/16');
          expect(initiative(model)).toEqual(losing(OPPONENT));
          // "They have nothing to play."
          expect(held(model, OPPONENT, 'EE')).toEqual([]);
          expect(held(model, OPPONENT, 'Dominant')).toEqual([]);
        }
        if (id === 'read-block-2') {
          expect(namesIn(model, 'hand', LEARNER)).toContain('Tall Egyptian');
          // Tall Egyptian is the only blocker the learner has that beats 8 / 8.
          const evil = model.cards().filter((c) => c.ownerSeat === LEARNER && c.def.type === 'Evil Character' && (c.zone === 'hand' || c.zone === 'territory'));
          expect(evil.filter((c) => Number(c.def.strength) >= 8 && Number(c.def.toughness) > 8).map((c) => c.def.name)).toEqual(['Tall Egyptian']);
        }
        if (id === 'spear-waits') {
          expect(totals(model)).toBe('9/9 v 12/11');
          expect(initiative(model)).toEqual(losing(LEARNER));
          // Make Bricks is the one evil enhancement the learner holds.
          expect(held(model, LEARNER, 'EE')).toEqual(['Make Bricks']);
        }
        if (id === 'their-chance') {
          // "They have no answer": no good enhancement in their hand. Said
          // while Benaiah is still in battle.
          expect(held(model, OPPONENT, 'GE')).toEqual([]);
          expect(held(model, OPPONENT, 'Dominant')).toEqual([]);
          expect(namesIn(model, 'battle', OPPONENT).sort()).toEqual(['Benaiah', "Jashobeam's Spear"]);
        }
        if (id === 'opp-loses-2') {
          // Benaiah went under the deck.
          expect(namesIn(model, 'battle', OPPONENT)).toEqual(["Jashobeam's Spear"]);
          const deck = namesIn(model, 'deck', OPPONENT);
          expect(deck[deck.length - 1]).toBe('Benaiah');
        }
        if (id === 'numbers-3') {
          expect(totals(model)).toBe('6/6 v 6/12');
          expect(initiative(model)).toEqual(losing(LEARNER));
          // The Dagger is the learner's only good enhancement.
          expect(held(model, LEARNER, 'GE')).toEqual(["Ehud's Dagger"]);
        }
        if (id === 'dagger-aims') {
          // The Dagger alone still leaves Gideon losing.
          expect(totals(model)).toBe('8/6 v 6/12');
          expect(initiative(model)).toEqual(losing(LEARNER));
        }
        if (id === 'opp-finds-nothing') {
          // The two drawn are not Displeased Philistines, and they hold no other black enhancement.
          expect(namesIn(model, 'hand', OPPONENT)).toEqual(expect.arrayContaining(['Eleazar', 'Sibbechai']));
          expect(held(model, OPPONENT, 'EE')).toEqual([]);
          expect(at(model, mine("Ehud's Dagger")).note).toBe('Interrupted');
        }
        if (id === 'interrupt-lesson') expect(at(model, mine("Ehud's Dagger")).note).toBe('');
        if (id === 'win-3') {
          expect(namesIn(model, 'battle', OPPONENT).filter((n) => n !== 'Philistine Chariots')).toEqual([]);
          expect(at(model, mine("Ehud's Dagger")).attachedTo).toBe(at(model, mine('Gideon')).id);
        }
        if (id === 'read-cbi') expect(namesIn(model, 'hand', LEARNER)).toContain('Cruel Taskmaster');
        if (id === 'numbers-4') {
          expect(totals(model)).toBe('6/6 v 4/5');
          expect(initiative(model)).toEqual(losing(OPPONENT));
          expect(namesIn(model, 'discard', OPPONENT)).toEqual(expect.arrayContaining(['Come and Fight', 'No Blacksmiths in Israel']));
        }
        if (id === 'your-chance') {
          // Egyptian Chariots is the learner's only evil enhancement here.
          expect(held(model, LEARNER, 'EE')).toEqual(['Egyptian Chariots']);
        }
        if (id === 'sword-aims') {
          // "They hold no good enhancement that interrupts or negates": none at
          // all after the Stones. Said while Asahel is still in battle.
          expect(held(model, OPPONENT, 'GE')).toEqual([]);
          expect(namesIn(model, 'battle', OPPONENT).sort()).toEqual(['Asahel', 'Five Smooth Stones']);
          expect(at(model, theirs('Five Smooth Stones')).note).toBe('Interrupted');
        }
        if (id === 'asahel-gone') {
          // The Stones are left in battle with no character to use them.
          expect(totals(model)).toBe('11/14 v 2/0');
          expect(namesIn(model, 'battle', OPPONENT)).toEqual(['Five Smooth Stones']);
          expect(namesIn(model, 'discard', OPPONENT)).toContain('Asahel');
        }
        if (id === 'numbers-5') {
          expect(totals(model)).toBe('14/14 v 2/3');
          expect(initiative(model)).toEqual(losing(OPPONENT));
        }
        if (id === 'read-bounce') {
          // "You hold no enhancement that interrupts or negates." (Special
          // Initiative takes an enhancement: Egyptian Wise Men, a character
          // with a negate, are in the hand and do not count.)
          const answers = hand(model, LEARNER).filter((c) => (c.def.type === 'GE' || c.def.type === 'EE') && /interrupt|negate/i.test(c.def.ability));
          expect(answers.map((c) => c.def.name)).toEqual([]);
        }
        if (id === 'numbers-6') {
          expect(totals(model)).toBe('0/0 v 18/11');
          // No card or pair of the learner's makes 11 strength or survives 18.
          const blockers = model.cards().filter((c) => c.ownerSeat === LEARNER && c.def.type === 'Evil Character' && (c.zone === 'hand' || c.zone === 'territory'));
          for (const b of blockers) {
            expect(Number(b.def.strength) >= 11 || Number(b.def.toughness) > 18, b.def.name).toBe(false);
          }
          expect(blockers.map((b) => b.def.name)).toEqual(expect.arrayContaining(['Tall Egyptian', 'Egyptian Wise Men']));
          expect(Math.max(...blockers.map((b) => Number(b.def.strength)))).toBe(9);
          expect(held(model, LEARNER, 'EE')).toEqual([]);
          expect(namesIn(model, 'hand', LEARNER)).toContain('Egyptian Wise Men');
          expect(at(model, theirs('Shields of Gold')).attachedTo).toBe(at(model, theirs('David')).id);
        }
        if (id === 'jawbone-ability') {
          expect(namesIn(model, 'territory', OPPONENT).filter((n) => /Raiders|Servants|Archer/.test(n)).sort()).toEqual(['Philistine Archer', 'Philistine Raiders', 'Servants of Achish']);
          // The Archer banded to Raiders could not beat Samson with the Jawbone, 13 / 12.
          const pair = model.cards().filter((c) => c.ownerSeat === OPPONENT && ['Philistine Archer', 'Philistine Raiders'].includes(c.def.name)).map((c) => c.def);
          expect(pair.reduce((n, d) => n + Number(d.strength), 0)).toBe(10);
          expect(pair.reduce((n, d) => n + Number(d.toughness), 0)).toBe(11);
          expect(at(model, mine('Jawbone of a Donkey')).attachedTo).toBe(at(model, mine('Samson')).id);
          expect(namesIn(model, 'territory', LEARNER)).toContain('Gideon');
        }
        if (id === 'negate-ahead') expect(at(model, theirs('Philistine Raiders')).note).toBe('Negated');
        if (id === 'numbers-7') {
          expect(totals(model)).toBe('13/12 v 7/6');
          expect(initiative(model)).toEqual(losing(OPPONENT));
          expect(held(model, OPPONENT, 'EE')).toEqual([]);
          expect(held(model, OPPONENT, 'Dominant')).toEqual([]);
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
    for (const n of [...handAtTurnEnd, ...opponentHandAtTurnEnd]) expect(n).toBeLessThanOrEqual(8);
    // Three is the most either half of the battle ever holds (a character and
    // two enhancements on it); six fit on a phone's half.
    expect(mostOnOneSide).toBe(3);

    // Every step was shown, in order, and nothing needed putting right.
    expect([...seenAt.keys()]).toEqual(lesson.steps.map((s) => s.id));
    expect(trace.filter((t) => t.next.kind === 'repair')).toEqual([]);
    for (const step of lesson.steps) {
      expect([...bannerAt.get(step.id)!], step.id).toEqual([step.banner ?? null]);
    }

    expect(defeated).toEqual(['Goliath', 'Philistine Raiders']);
    // Benaiah goes under their deck by the menu's Bottom of Deck, which the check now sees as it sees any move out.
    expect(byAbility).toEqual(['Benaiah', 'The Twelve-Fingered Giant', 'Asahel', 'Deborah the Judge', 'Samson']);

    expect(namesIn(model, 'land-of-redemption', LEARNER)).toEqual([
      'Lost Soul "Widow" [I Kings 17:12]',
      'Lost Soul "Lost Boy" [Ezekiel 34:12]',
      'Lost Soul "Captive" [II Timothy 2:26]',
      'Lost Soul "Shepherds" [I Samuel 25:7]',
    ]);
    expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual([]);
    expect(namesIn(model, 'land-of-bondage', LEARNER)).toHaveLength(1);
    // Samson keeps the Jawbone, Gideon the Dagger.
    expect(at(model, mine('Jawbone of a Donkey')).attachedTo).toBe(at(model, mine('Samson')).id);
    expect(at(model, mine("Ehud's Dagger")).attachedTo).toBe(at(model, mine('Gideon')).id);
    expect(namesIn(model, 'deck', LEARNER)).toEqual(LEARNER_DECK_LEFT);
    expect(namesIn(model, 'deck', OPPONENT)).toEqual(OPPONENT_DECK_LEFT);
    expect(model.snapshot().cards.filter((c) => c.note !== '')).toEqual([]);
    expect(model.snapshot()).toMatchObject({ turnSeat: LEARNER, battleState: '' });
  });

  it('lays every battle out in order when the learner lets go of each card by hand', async () => {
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
    expect(phaseAt.get('play-prevent')).toBe('battle');
    expect(phaseAt.get('underdeck')).toBe('battle');
    expect(phaseAt.get('discard-giant')).toBe('battle');
    expect(phaseAt.get('draw-in-pause')).toBe('battle');
    expect(phaseAt.get('end-battle-5')).toBe('battle');
    expect(phaseAt.get('read-equip')).toBe('preparation');
    expect(phaseAt.get('place-samson')).toBe('preparation');
    expect(phaseAt.get('give-jawbone')).toBe('preparation');
    expect(phaseAt.get('negate-raiders')).toBe('battle');
    expect(phaseAt.get('play-son-of-god')).toBe('discard');
  });

  it('answers a menu opened on Servants of Achish or Philistine Archer on turn 7 with a line of its own', async () => {
    const model = createTableModel(lesson);
    let reached: RunnerOutput | null = null;
    class Stop extends Error {}
    await playLesson(lesson, model, {
      onOutput: (o) => {
        if (o.stepId === 'negate-raiders' && o.next.kind === 'wait') {
          reached = o;
          throw new Stop();
        }
      },
    }).catch((e) => {
      if (!(e instanceof Stop)) throw e;
    });
    const out = reached as RunnerOutput | null;
    if (!out) throw new Error('never reached negate-raiders');
    const raiders = at(model, theirs('Philistine Raiders'));
    expect(out.gate.menus).toEqual([{ cardId: raiders.id, items: ['negated'] }]);
    expect(out.gate.notes).toEqual([{ cardId: raiders.id, text: 'Negated' }]);
    expect(out.tutor!.hint).toBe('card-menu');
    const tried = runLesson(lesson, noteMiss(out.progress, at(model, theirs('Servants of Achish')).id), model.snapshot());
    expect(tried.tutor!.text).toBe('Servants of Achish have no ability, so there is nothing to negate. Pick another card.');
    const triedArcher = runLesson(lesson, noteMiss(out.progress, at(model, theirs('Philistine Archer')).id), model.snapshot());
    expect(triedArcher.tutor!.text).toBe("The Archer could band to Raiders, but their strength 10 can't beat Samson's toughness 12. Pick another card.");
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

  it('stops, rather than hangs, when the game server refuses a scripted move', async () => {
    const model = createTableModel(lesson);
    const { out } = await playLesson(lesson, model, {
      reducers: { ...model, setNote: () => Promise.reject(new Error('Card not in this game')) },
    });
    expect(out.status).toBe('stopped');
    expect(out.stepId).toBe('sword-prevented');
  });
});
