// Plays the dominants lesson from the deal to the completion screen against
// the in-memory table model, doing each thing BaboonyTim asks for and letting
// the script play the opponent and act out the abilities. This is the test
// that catches a deck order that does not match the steps, and a line of his
// that the table does not bear out.

import { describe, expect, it } from 'vitest';
import { expectedDeck, findCard, noteMiss, runLesson, soulsRedeemed, type RunnerOutput } from '../../../runner/lessonRunner';
import { createTableModel, type TableModel } from '../../../runner/tableModel';
import { battleLayoutProblems, initiative, losing, territoryRowProblems, withBattleChecks } from '../../../runner/__tests__/battleChecks';
import { playLesson } from '../../../runner/__tests__/playLesson';
import type { CardRef, Seat } from '../../types';
import { dominantsLesson as lesson } from '../lesson';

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

// Ruthless and then the learner's two Lost Souls lie under its deck from
// turn 4, Esau's Anger under theirs from turn 1.
const PRISONER = 'Lost Soul "Prisoner" [Isaiah 42:7]';
const SHUT_DOOR = 'Lost Soul "Shut Door" [Luke 13:25]';
const LEARNER_DECK_LEFT = ['Egyptian Soothsayers', "Samson's Strength", 'Egyptian Harvesters', 'Ruthless', PRISONER, SHUT_DOOR];
const OPPONENT_DECK_LEFT = ['David', 'Elhanan', 'Lahmi', 'No Blacksmiths in Israel', 'Ishbibenob', "Esau's Anger"];

describe('dominants lesson: the whole script', () => {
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
          // Turn 1: Jacob's Ladder is the learner's only good enhancement, and no Angel of the Lord.
          expect(held(model, LEARNER, 'GE')).toEqual(["Jacob's Ladder"]);
          expect(held(model, LEARNER, 'Dominant').sort()).toEqual(['Burial', 'Christian Martyr', 'Pillar of Fire', 'Son of God']);
          // Esau's Anger is the opponent's only enhancement, and it holds no Dominant.
          expect([...held(model, OPPONENT, 'EE'), ...held(model, OPPONENT, 'GE')]).toEqual(["Esau's Anger"]);
          expect(held(model, OPPONENT, 'Dominant')).toEqual([]);
        }
        if (id === 'numbers-1') {
          expect(totals(model)).toBe('10/10 v 12/12');
          expect(initiative(model)).toEqual(losing(LEARNER));
        }
        if (id === 'numbers-ladder') {
          expect(totals(model)).toBe('14/14 v 12/12');
          expect(initiative(model)).toEqual(losing(OPPONENT));
        }
        if (id === 'numbers-anger') {
          expect(totals(model)).toBe('14/14 v 15/15');
          expect(initiative(model)).toEqual(losing(LEARNER));
          // No good enhancement left: the Dominant is the answer.
          expect(held(model, LEARNER, 'GE')).toEqual([]);
        }
        if (id === 'numbers-pillar') {
          expect(totals(model)).toBe('14/14 v 12/12');
          expect(initiative(model)).toEqual(losing(OPPONENT));
          // Esau's Anger went under their deck; Pillar of Fire is discarded.
          const deck = namesIn(model, 'deck', OPPONENT);
          expect(deck[deck.length - 1]).toBe("Esau's Anger");
          expect(namesIn(model, 'discard', LEARNER)).toEqual(['Pillar of Fire']);
          // "They have nothing to play."
          expect([...held(model, OPPONENT, 'EE'), ...held(model, OPPONENT, 'GE'), ...held(model, OPPONENT, 'Dominant')]).toEqual([]);
        }
        if (id === 'no-block-2') {
          expect(totals(model)).toBe('0/0 v 8/8');
          // Pharaoh's Butler is the learner's only Evil Character in hand, and he cannot stop Abishai.
          expect(held(model, LEARNER, 'Evil Character')).toEqual(["Pharaoh's Butler"]);
          expect(namesIn(model, 'territory', OPPONENT)).toEqual(['Laban']);
        }
        if (id === 'opp-passes-2') {
          // They pass Action Priority holding a Dominant of their own, kept for turn 3.
          expect(held(model, OPPONENT, 'Dominant')).toEqual(['Christian Martyr']);
          expect(namesIn(model, 'territory', LEARNER)).not.toContain('Christian Martyr');
        }
        if (id === 'their-chance-2') {
          // No interrupt or negate in their hand (nor anything else to play).
          expect([...held(model, OPPONENT, 'EE'), ...held(model, OPPONENT, 'GE')]).toEqual([]);
          // Said while the discard waits: Abishai is their only character in battle, and not gone yet.
          expect(namesIn(model, 'battle', OPPONENT)).toEqual(['Abishai']);
          expect(namesIn(model, 'territory', LEARNER)).toContain('Christian Martyr');
        }
        if (id === 'their-chance-3') {
          expect(namesIn(model, 'battle', OPPONENT)).toEqual(['Laban']);
          expect(namesIn(model, 'territory', LEARNER)).toContain('Angel of the Lord');
        }
        if (id === 'stalemate-3') {
          expect(totals(model)).toBe('10/10 v 6/12');
          // A stalemate in which they played last: the initiative is the learner's.
          // The model does not record who played last, so the test says so
          // (Laban's block); the real table stamps it when the blocker
          // enters battle, and the banner was seen to read "Initiative: You
          // (stalemate)" in a browser.
          expect(initiative(model, OPPONENT)).toEqual({ kind: 'initiative', seat: String(LEARNER), reason: 'stalemate' });
          // No good enhancement to break it: Angel of the Lord is the answer.
          expect(held(model, LEARNER, 'GE')).toEqual([]);
          expect(held(model, LEARNER, 'Dominant').sort()).toEqual(['Angel of the Lord', 'Burial', 'Son of God']);
          // They hold Christian Martyr, and nothing else to play.
          expect(held(model, OPPONENT, 'Dominant')).toEqual(['Christian Martyr']);
          expect([...held(model, OPPONENT, 'EE'), ...held(model, OPPONENT, 'GE')]).toEqual([]);
        }
        if (id === 'your-priority-3') {
          // "You keep yours for later": Son of God and Burial.
          expect(held(model, LEARNER, 'Dominant').sort()).toEqual(['Burial', 'Son of God']);
          expect(namesIn(model, 'battle', LEARNER)).toEqual(['Jacob']);
        }
        if (id === 'your-chance-3') {
          expect(namesIn(model, 'battle', LEARNER)).toEqual(['Jacob']);
          expect(namesIn(model, 'battle', OPPONENT)).toEqual([]);
          expect(namesIn(model, 'territory', OPPONENT)).toEqual(['Christian Martyr']);
          // No interrupt or negate in the learner's hand either.
          expect([...held(model, LEARNER, 'EE'), ...held(model, LEARNER, 'GE')]).toEqual(['Ruthless']);
        }
        if (id === 'numbers-4') {
          expect(totals(model)).toBe('9/9 v 11/11');
          expect(initiative(model)).toEqual(losing(LEARNER));
          // Ruthless is the learner's only evil enhancement.
          expect(held(model, LEARNER, 'EE')).toEqual(['Ruthless']);
          expect(held(model, LEARNER, 'Dominant').sort()).toEqual(['Burial', 'Son of God']);
          // Royal Parade was the opponent's only good enhancement.
          expect(held(model, OPPONENT, 'GE')).toEqual([]);
        }
        if (id === 'numbers-ruthless') {
          expect(totals(model)).toBe('12/12 v 11/11');
          expect(initiative(model)).toEqual(losing(OPPONENT));
        }
        if (id === 'numbers-4b') {
          expect(totals(model)).toBe('9/9 v 11/11');
          expect(initiative(model)).toEqual(losing(LEARNER));
          const deck = namesIn(model, 'deck', LEARNER);
          expect(deck[deck.length - 1]).toBe('Ruthless');
          // "You hold no enhancement that helps."
          expect([...held(model, LEARNER, 'EE'), ...held(model, LEARNER, 'GE')]).toEqual([]);
        }
        if (id === 'read-burial') {
          // Burial's two souls: exactly these are in the learner's Land of Bondage.
          expect(namesIn(model, 'land-of-bondage', LEARNER).sort()).toEqual([PRISONER, SHUT_DOOR].sort());
          expect(held(model, LEARNER, 'Dominant').sort()).toEqual(['Burial', 'Son of God']);
        }
        if (id === 'opp-passes-4') {
          // "They have no Dominant left."
          expect(held(model, OPPONENT, 'Dominant')).toEqual([]);
        }
        if (id === 'burial-discarded') {
          expect(namesIn(model, 'land-of-bondage', LEARNER)).toEqual([]);
          expect(namesIn(model, 'deck', LEARNER).slice(-3)).toEqual(['Ruthless', PRISONER, SHUT_DOOR]);
        }
        if (id === 'no-rescue-4') {
          // Battle Lost with no soul at stake ends the battle: nobody rescued.
          expect(model.snapshot().battleState).toBe('');
          expect(soulsRedeemed(model.snapshot(), OPPONENT)).toBe(0);
        }
        if (id === 'plan-5') {
          // Three souls wait in their Land of Bondage for the three rescues.
          expect(namesIn(model, 'land-of-bondage', OPPONENT)).toHaveLength(3);
          expect(held(model, LEARNER, 'Dominant').sort()).toEqual(['New Jerusalem', 'Son of God']);
        }
        if (id === 'opp-no-block-5') {
          // Nothing in their hand can beat Abraham, and nothing else to play.
          for (const c of hand(model, OPPONENT).filter((x) => x.def.type === 'Evil Character')) {
            expect(Number(c.def.strength) >= 8 || Number(c.def.toughness) > 8, c.def.name).toBe(false);
          }
          expect([...held(model, OPPONENT, 'EE'), ...held(model, OPPONENT, 'GE'), ...held(model, OPPONENT, 'Dominant')]).toEqual([]);
        }
        if (id === 'play-new-jerusalem') {
          // Son of God is already in the discard pile, on top.
          const pile = namesIn(model, 'discard', LEARNER);
          expect(pile[pile.length - 1]).toBe('Son of God');
          expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(3);
        }

        // Hands at the end of each turn.
        if (id.startsWith('end-turn-')) handAtTurnEnd.push(hand(model, LEARNER).length);
        if (id.startsWith('opp-ends-')) opponentHandAtTurnEnd.push(hand(model, OPPONENT).length);
      },
    });

    expect(problems).toEqual([]);
    expect(out.status).toBe('complete');
    expect(soulsRedeemed(model.snapshot(), LEARNER)).toBe(4);
    expect(soulsRedeemed(model.snapshot(), OPPONENT)).toBe(0);
    expect(handAtTurnEnd).toEqual([5, 6]);
    expect(opponentHandAtTurnEnd).toEqual([7, 6]);
    for (const n of [...handAtTurnEnd, ...opponentHandAtTurnEnd]) expect(n).toBeLessThanOrEqual(8);
    // A character and one or two enhancements on it: six fit on a phone's half.
    expect(mostOnOneSide).toBe(2);

    // Every step was shown, in order, and nothing needed putting right.
    expect([...seenAt.keys()]).toEqual(lesson.steps.map((s) => s.id));
    expect(trace.filter((t) => t.next.kind === 'repair')).toEqual([]);
    for (const step of lesson.steps) {
      expect([...bannerAt.get(step.id)!], step.id).toEqual([step.banner ?? null]);
    }

    expect(defeated).toEqual(['Esau', 'Tall Egyptian']);
    expect(byAbility).toEqual(['Abishai', 'Laban', 'Jacob']);

    expect(namesIn(model, 'land-of-redemption', LEARNER)).toEqual([
      'Lost Soul "Widow" [I Kings 17:12]',
      'Lost Soul "Lost Boy" [Ezekiel 34:12]',
      'Lost Soul "Captive" [II Timothy 2:26]',
      'Lost Soul "Shepherds" [I Samuel 25:7]',
    ]);
    expect(namesIn(model, 'land-of-bondage', OPPONENT)).toEqual([]);
    expect(namesIn(model, 'land-of-bondage', LEARNER)).toEqual([]);
    // Every Dominant ends in its owner's discard pile.
    expect(namesIn(model, 'discard', LEARNER)).toEqual(expect.arrayContaining(['Pillar of Fire', 'Christian Martyr', 'Angel of the Lord', 'Burial', 'Son of God', 'New Jerusalem']));
    expect(namesIn(model, 'discard', OPPONENT)).toEqual(expect.arrayContaining(['Christian Martyr', 'Pillar of Fire']));
    expect(model.cards().filter((c) => c.def.type === 'Dominant' && c.zone !== 'discard').map((c) => c.def.name)).toEqual([]);
    expect(namesIn(model, 'deck', LEARNER)).toEqual(LEARNER_DECK_LEFT);
    expect(namesIn(model, 'deck', OPPONENT)).toEqual(OPPONENT_DECK_LEFT);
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
          untidy.push(...territoryRowProblems(model, LEARNER, { hero: 0.05, evil: 0.45 }).map((p) => `${o.stepId}: ${p}`));
          untidy.push(...territoryRowProblems(model, OPPONENT, { hero: 0.3, evil: 0.63 }).map((p) => `${o.stepId}: ${p}`));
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
    expect(phaseAt.get('underdeck-anger')).toBe('battle');
    expect(phaseAt.get('play-martyr')).toBe('battle');
    expect(phaseAt.get('play-angel')).toBe('battle');
    expect(phaseAt.get('end-battle-3')).toBe('battle');
    expect(phaseAt.get('play-ruthless')).toBe('battle');
    expect(phaseAt.get('bury-first')).toBe('battle');
    expect(phaseAt.get('play-son-of-god')).toBe('discard');
    expect(phaseAt.get('take-soul-4')).toBe('discard');
  });

  it('answers a menu opened on Esau on turn 1 with a line of its own', async () => {
    const model = createTableModel(lesson);
    let reached: RunnerOutput | null = null;
    class Stop extends Error {}
    await playLesson(lesson, model, {
      onOutput: (o) => {
        if (o.stepId === 'underdeck-anger' && o.next.kind === 'wait') {
          reached = o;
          throw new Stop();
        }
      },
    }).catch((e) => {
      if (!(e instanceof Stop)) throw e;
    });
    const out = reached as RunnerOutput | null;
    if (!out) throw new Error('never reached underdeck-anger');
    const anger = at(model, theirs("Esau's Anger"));
    expect(out.gate.menus).toEqual([{ cardId: anger.id, items: ['bottom-of-deck'] }]);
    expect(out.tutor!.hint).toBe('card-menu');
    const tried = runLesson(lesson, noteMiss(out.progress, at(model, theirs('Esau')).id), model.snapshot());
    expect(tried.tutor!.text).toMatch(/^Pillar of Fire cannot take a character/);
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
    expect(at(model, mine('Ruthless')).zone).toBe('deck');
    expect(at(model, mine(PRISONER)).zone).toBe('deck');
  });

  it('stops, rather than hangs, when the game server refuses a scripted move', async () => {
    const model = createTableModel(lesson);
    const { out } = await playLesson(lesson, model, {
      reducers: { ...model, moveCardToBottomOfDeck: () => Promise.reject(new Error('Card not in this game')) },
    });
    expect(out.status).toBe('stopped');
    expect(out.stepId).toBe('pillar-underdecks');
  });
});
