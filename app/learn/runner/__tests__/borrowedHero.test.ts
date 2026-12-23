// The parts of the script vocabulary the eighth lesson needs: the learner
// moves the opponent's cards about in a battle. One of their Evil Characters
// goes onto their own half (the learner chose the blocker), one of their
// Heroes fights on the learner's half (borrowed by a band) with an enhancement
// of the learner's on him, a Hero goes home out of a battle (withdrawn), and
// one goes on top of his deck from the card menu (topdecked).

import { describe, expect, it } from 'vitest';
import type { CardRef, Lesson, LessonCard, LessonCardType } from '../../lessons/types';
import { acrossTheTable } from '../battleSlots';
import { expectedDeck, findCard, isMet, indexCards } from '../lessonRunner';
import { createTableModel, type TableModel } from '../tableModel';
import { battleLayoutProblems, initiative } from './battleChecks';
import { battleRow, playLesson } from './playLesson';

const card = (name: string, type: LessonCardType, strength: string, toughness: string): LessonCard => ({
  key: name.toLowerCase(),
  name,
  type,
  brigade: type === 'Evil Character' ? 'Black' : 'White',
  strength,
  toughness,
  alignment: type === 'Evil Character' ? 'Evil' : 'Good',
  reference: '',
  ability: '',
  identifier: '',
  cardSet: 'Lesson',
  cardImgFile: '',
});

const mine = (name: string): CardRef => ({ seat: 0, name });
const theirs = (name: string): CardRef => ({ seat: 1, name });
const barak = mine('Barak');
const hands = mine('Hands');
const caleb = theirs('Caleb');
const moses = theirs('Moses');
const goliath = theirs('Goliath');

const myHand = { zone: 'hand', seat: 0 } as const;
const myBattle = { zone: 'battle', seat: 0 } as const;
const theirBattle = { zone: 'battle', seat: 1 } as const;
const theirTerritory = { zone: 'territory', seat: 1 } as const;

const lesson: Lesson = {
  id: 'borrowed',
  learnerSeat: 0,
  firstSeat: 0,
  seats: [
    { displayName: 'You', deck: [card('Barak', 'Hero', '5', '4'), card('Hands', 'GE', '3', '3'), card('Spare', 'Hero', '1', '1')], handSize: 2 },
    {
      displayName: 'Opponent',
      deck: [card('Caleb', 'Hero', '8', '8'), card('Goliath', 'Evil Character', '12', '12'), card('Moses', 'Hero', '10', '10'), card('Deep', 'Hero', '1', '1')],
      handSize: 3,
    },
  ],
  stopped: { text: 'Stopped.', mood: 'sad' },
  steps: [
    {
      id: 'set-up',
      kind: 'opponent',
      phase: 'preparation',
      actions: [
        { type: 'playToTerritory', card: caleb },
        { type: 'playToTerritory', card: goliath },
        { type: 'playToTerritory', card: moses },
      ],
    },
    {
      id: 'attack',
      kind: 'do',
      phase: 'battle',
      bubble: { text: 'Attack with Barak.', mood: 'question' },
      allow: { moves: [{ card: barak, from: myHand, to: myBattle }] },
      expect: [{ type: 'cardInBattle', card: barak, side: 0 }],
      notThatOne: [],
    },
    {
      id: 'choose-blocker',
      kind: 'do',
      bubble: { text: 'Choose Goliath to block.', mood: 'question' },
      allow: { moves: [{ card: goliath, from: theirTerritory, to: theirBattle }] },
      expect: [{ type: 'cardInBattle', card: goliath, side: 1 }],
      notThatOne: [],
    },
    {
      id: 'borrow',
      kind: 'do',
      bubble: { text: 'Band to Caleb.', mood: 'question' },
      allow: { moves: [{ card: caleb, from: theirTerritory, to: myBattle }] },
      expect: [{ type: 'cardInBattle', card: caleb, side: 0 }],
      notThatOne: [],
    },
    {
      id: 'enhance',
      kind: 'do',
      bubble: { text: 'Play Hands on Caleb.', mood: 'question' },
      allow: { moves: [{ card: hands, from: myHand, to: myBattle }] },
      expect: [{ type: 'cardInBattle', card: hands, side: 0, on: caleb }],
      notThatOne: [],
    },
    {
      id: 'withdraw',
      kind: 'do',
      leavesBattleByAbility: [caleb],
      bubble: { text: 'Send Caleb home.', mood: 'question' },
      allow: { moves: [{ card: caleb, from: { zone: 'battle', seat: 1 }, to: theirTerritory }] },
      expect: [{ type: 'cardInZone', card: caleb, zone: 'territory', seat: 1 }],
      notThatOne: [],
    },
    {
      id: 'topdeck',
      kind: 'do',
      bubble: { text: 'Put Moses on top of their deck.', mood: 'question', hint: 'card-menu' },
      allow: { menu: [{ card: moses, from: theirTerritory, item: 'top-of-deck' }] },
      expect: [{ type: 'cardInZone', card: moses, zone: 'deck', seat: 1 }],
      notThatOne: [],
    },
    { id: 'after', kind: 'say', bubbles: [{ text: 'There.', mood: 'happy' }] },
    { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] },
  ],
};

const at = (model: TableModel, ref: CardRef) => findCard(model.snapshot(), ref)!;
const names = (model: TableModel, side: 0 | 1) => battleRow(model, side).map((c) => c.def.name).sort();

describe.each([['neatly', false], ['by hand', true]])("the opponent's cards moved by the learner, set down %s", (_how, byHand) => {
  it('stand where the lesson wants them, and count for the side they fight on', async () => {
    const model = createTableModel(lesson);
    const seen: Record<string, { left: string[]; right: string[] }> = {};
    const { out } = await playLesson(lesson, model, {
      byHand,
      onOutput: (o) => {
        if (o.next.kind !== 'wait' || model.snapshot().battleState === '') return;
        // Once Caleb has gone home, the card played on him lies on nobody.
        if (at(model, caleb).zone === 'battle') expect(battleLayoutProblems(model), o.stepId ?? '').toEqual([]);
        seen[o.stepId ?? ''] = { left: names(model, 1), right: names(model, 0) };
        if (o.stepId === 'enhance') {
          // Barak 5 / 4 and Caleb 8 / 8 against Goliath 12 / 12: both sides fall.
          expect(initiative(model, 1)).toMatchObject({ reason: 'mutual-destruction' });
        }
        if (o.stepId === 'withdraw') {
          // 16 / 15 against 12 / 12, and Caleb is still the opponent's card.
          expect(initiative(model)).toMatchObject({ kind: 'initiative', seat: '1', reason: 'losing' });
          expect(at(model, caleb).ownerSeat).toBe(1);
        }
      },
    });
    expect(out.status).toBe('complete');
    expect(seen.borrow).toEqual({ left: ['Goliath'], right: ['Barak'] });
    expect(seen.enhance).toEqual({ left: ['Goliath'], right: ['Barak', 'Caleb'] });
    expect(seen.withdraw).toEqual({ left: ['Goliath'], right: ['Barak', 'Caleb', 'Hands'] });
    expect(at(model, caleb)).toMatchObject({ zone: 'territory', ownerSeat: 1 });
  });
});

/** Stops the lesson the first time `stepId` waits on the learner. */
async function playTo(stepId: string) {
  const model = createTableModel(lesson);
  let progress: Parameters<typeof playLesson>[2] extends { start?: infer P } | undefined ? P : never;
  await playLesson(lesson, model, {
    onOutput: (o) => {
      if (o.stepId !== stepId || o.next.kind !== 'wait') return;
      progress = o.progress;
      throw new Error('stop');
    },
  }).catch((e) => { if (e.message !== 'stop') throw e; });
  return { model, progress };
}

describe('a card set down in the wrong place', () => {
  it('is slid across: a borrowed Hero left on his own half', async () => {
    const { model, progress } = await playTo('borrow');
    await model.moveCard(at(model, caleb).id, 'battle', '0.7', '0.3', null);
    expect(names(model, 1)).toEqual(['Caleb', 'Goliath']);
    let shown = false;
    await playLesson(lesson, model, {
      start: progress,
      onOutput: (o) => {
        if (shown || o.stepId !== 'enhance' || o.next.kind !== 'wait') return;
        shown = true;
        expect(names(model, 0)).toEqual(['Barak', 'Caleb']);
        expect(battleLayoutProblems(model)).toEqual([]);
      },
    });
    expect(shown).toBe(true);
  });

  it('is slid onto the character the step names, when it was dropped on the other one', async () => {
    const { model, progress } = await playTo('enhance');
    const hero = at(model, barak);
    await model.moveCard(at(model, hands).id, 'battle', String((hero.posX as number) + 0.01), '0.3', null);
    let shown = false;
    await playLesson(lesson, model, {
      start: progress,
      onOutput: (o) => {
        if (shown || o.stepId !== 'withdraw' || o.next.kind !== 'wait') return;
        shown = true;
        const width = model.snapshot().battleCardRelW;
        const host = acrossTheTable({ x: at(model, caleb).posX as number, y: at(model, caleb).posY as number }, width, model.snapshot().battleCardRelH);
        expect(at(model, hands).posX).toBeCloseTo(host.x + width / 3, 3);
      },
    });
    expect(shown).toBe(true);
  });

  it('goes back across, when a borrowed Hero strays from the battle', async () => {
    const { model, progress } = await playTo('enhance');
    const before = at(model, caleb);
    await model.moveCard(before.id, 'territory', '0.4', '0.3', 1);
    let shown = false;
    await playLesson(lesson, model, {
      start: progress,
      onOutput: (o) => {
        if (shown || o.stepId !== 'enhance' || o.next.kind !== 'wait') return;
        shown = true;
        expect(at(model, caleb)).toMatchObject({ zone: 'battle', posX: before.posX });
        expect(names(model, 0)).toEqual(['Barak', 'Caleb']);
      },
    });
    expect(shown).toBe(true);
  });
});

describe('a Hero put on top of his deck', () => {
  it("is on top of the script's idea of that deck from the next step on", async () => {
    const step = lesson.steps.findIndex((s) => s.id === 'after');
    expect(expectedDeck(lesson, step - 1, 1)).toEqual(['Deep']);
    expect(expectedDeck(lesson, step, 1)).toEqual(['Moses', 'Deep']);
    const model = createTableModel(lesson);
    const { trace } = await playLesson(lesson, model);
    expect(trace.filter((t) => t.next.kind === 'repair' && t.next.repairs.some((r) => r.type === 'toTopOfDeck'))).toEqual([]);
    const table = model.snapshot();
    expect(isMet({ type: 'cardInZone', card: moses, zone: 'deck', seat: 1 }, table, indexCards(table), lesson)).toBe(true);
    expect(at(model, moses).zoneIndex).toBe(0);
  });
});
