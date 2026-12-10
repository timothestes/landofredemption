// Face-down cards and a flip: an Artifact played from a hand lands face down,
// a menu step turns it over, and the script can turn a card over once. Played
// on the in-memory table model, like the runner's other tests.

import { describe, expect, it } from 'vitest';
import { judgeGatedCall, type GateTableView } from '@/app/play/lesson/lessonGate';
import type { Lesson, LessonCard, LessonCardType, TableSnapshot } from '../../lessons/types';
import { findCard, indexCards, isMet, type LessonGate } from '../lessonRunner';
import { createTableModel, type TableModel } from '../tableModel';
import { playLesson } from './playLesson';

const card = (name: string, type: LessonCardType, strength = '', toughness = ''): LessonCard => ({
  key: name.toLowerCase().replace(/[^a-z]+/g, '-'),
  name,
  type,
  brigade: type === 'Hero' || type === 'GE' ? 'Gold' : 'Black',
  strength,
  toughness,
  alignment: type === 'Hero' || type === 'GE' ? 'Good' : 'Evil',
  reference: '',
  ability: '',
  identifier: '',
  cardSet: 'Lesson',
  cardImgFile: '',
});

const DECK_1 = card('Deck One', 'Hero', '1', '1');
const DECK_2 = card('Deck Two', 'Hero', '1', '1');
const DECK_3 = card('Deck Three', 'Hero', '1', '1');
const ARK = card('Ark Fixture', 'Artifact');
const TEMPLE = card('Temple Fixture', 'Fortress');
const CHAMPION = card('Champion', 'Hero', '5', '5');
const ALTAR = card('Altar Fixture', 'Artifact');
const OPP_1 = card('Opp One', 'Evil Character', '1', '1');
const OPP_2 = card('Opp Two', 'Evil Character', '1', '1');

const ark = { seat: 0, name: ARK.name } as const;
const temple = { seat: 0, name: TEMPLE.name } as const;
const champion = { seat: 0, name: CHAMPION.name } as const;
const altar = { seat: 1, name: ALTAR.name } as const;

const base = {
  id: 'flip',
  learnerSeat: 0,
  firstSeat: 0,
  stopped: { text: 'Stopped.', mood: 'sad' },
} as const;

const hand = { zone: 'hand', seat: 0 } as const;
const reserve = { zone: 'reserve', seat: 0 } as const;
const territory = { zone: 'territory', seat: 0 } as const;

// The learner takes the Ark to hand, puts it down, and turns it face up.
const turnArkUp: Lesson = {
  ...base,
  seats: [
    { displayName: 'You', deck: [DECK_1, DECK_2, DECK_3], handSize: 1, reserve: [ARK, TEMPLE] },
    { displayName: 'Opponent', deck: [OPP_1, OPP_2], handSize: 1 },
  ],
  steps: [
    {
      id: 'take-ark',
      kind: 'do',
      bubble: { text: 'Take the Ark to your hand.', mood: 'question' },
      allow: { moves: [{ card: ark, from: reserve, to: hand }] },
      expect: [{ type: 'cardInZone', card: ark, zone: 'hand', seat: 0 }],
      notThatOne: ['The Ark.'],
    },
    {
      id: 'put-ark-down',
      kind: 'do',
      bubble: { text: 'Put the Ark in your territory.', mood: 'question' },
      allow: { moves: [{ card: ark, from: hand, to: territory }] },
      expect: [{ type: 'cardInZone', card: ark, zone: 'territory', seat: 0 }],
      notThatOne: ['The Ark.'],
    },
    {
      id: 'turn-ark',
      kind: 'do',
      bubble: { text: 'Turn the Ark face up.', mood: 'question' },
      allow: { menu: [{ card: ark, from: territory, item: 'flip' }] },
      expect: [{ type: 'faceDown', card: ark, down: false }],
      notThatOne: ['Turn the Ark.'],
    },
    { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] },
  ],
};

const idOf = (model: TableModel, name: string) => model.cards().find((c) => c.def.name === name)!.id;
const flipped = (model: TableModel, name: string) => model.cards().find((c) => c.def.name === name)!.isFlipped;

describe('face-down cards', () => {
  it('an Artifact played from hand to territory lands face down; a Fortress and a Hero land face up', async () => {
    const lesson: Lesson = {
      ...turnArkUp,
      seats: [
        { displayName: 'You', deck: [DECK_1, DECK_2, DECK_3], handSize: 1, reserve: [ARK, TEMPLE, CHAMPION] },
        turnArkUp.seats[1],
      ],
    };
    const model = createTableModel(lesson);
    // Reserve cards start face down; leaving the Reserve turns them face up.
    for (const name of [ARK.name, TEMPLE.name, CHAMPION.name]) expect(flipped(model, name)).toBe(true);
    for (const name of [ARK.name, TEMPLE.name, CHAMPION.name]) {
      await model.moveCard(idOf(model, name), 'hand', '', '', 0);
      expect(flipped(model, name)).toBe(false);
    }
    for (const name of [ARK.name, TEMPLE.name, CHAMPION.name]) {
      await model.moveCard(idOf(model, name), 'territory', '0.3', '0.4', 0);
    }
    expect(flipped(model, ARK.name)).toBe(true);
    expect(flipped(model, TEMPLE.name)).toBe(false);
    expect(flipped(model, CHAMPION.name)).toBe(false);
    // The flag is in the snapshot, where the runner reads it.
    expect(findCard(model.snapshot(), ark)!.isFlipped).toBe(true);
    expect(findCard(model.snapshot(), temple)!.isFlipped).toBeFalsy();
    // A move within the territory keeps it.
    await model.moveCard(idOf(model, ARK.name), 'territory', '0.5', '0.4', 0);
    expect(flipped(model, ARK.name)).toBe(true);
  });

  it('a flip menu step is met when the card is face up', async () => {
    const model = createTableModel(turnArkUp);
    const atTurn: LessonGate[] = [];
    const { out } = await playLesson(turnArkUp, model, {
      onOutput: (o) => {
        if (o.stepId === 'turn-ark') atTurn.push(o.gate);
      },
    });
    expect(out.status).toBe('complete');
    // The step offered the one menu item, on the Ark.
    expect(atTurn[0].menus).toEqual([{ cardId: idOf(model, ARK.name), items: ['flip'] }]);
    expect(flipped(model, ARK.name)).toBe(false);
  });

  it('a flip on a card the step does not allow is refused', async () => {
    const model = createTableModel(turnArkUp);
    let gate: LessonGate | undefined;
    await playLesson(turnArkUp, model, {
      onOutput: (o) => {
        if (o.stepId === 'turn-ark') gate ??= o.gate;
      },
    });
    const arkId = idOf(model, ARK.name);
    const templeId = idOf(model, TEMPLE.name);
    const view: GateTableView = {
      findCard: (id) => {
        const c = model.cards().find((x) => x.id === id);
        return c && { zone: c.zone, ownerSeat: c.ownerSeat };
      },
      seatOfPlayer: () => undefined,
      mySeat: 0,
      battleAttackerSeat: '',
    };
    expect(judgeGatedCall(gate!, 'flipCard', [BigInt(arkId)], view)).toEqual({ allowed: true });
    const verdict = judgeGatedCall(gate!, 'flipCard', [BigInt(templeId)], view);
    expect(verdict).toEqual({ allowed: false, denied: { kind: 'card', cardId: templeId } });
  });

  it("the script's flip is applied once", async () => {
    const lesson: Lesson = {
      ...base,
      firstSeat: 1,
      seats: [
        { displayName: 'You', deck: [DECK_1, DECK_2, DECK_3], handSize: 1 },
        { displayName: 'Opponent', deck: [ALTAR, OPP_1, OPP_2], handSize: 1 },
      ],
      steps: [
        { id: 'play-altar', kind: 'opponent', actions: [{ type: 'playToTerritory', card: altar }] },
        { id: 'flip-altar', kind: 'opponent', actions: [{ type: 'flip', card: altar, faceDown: false }] },
        { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] },
      ],
    };
    const model = createTableModel(lesson);
    let flips = 0;
    const reducers = {
      ...model,
      flipCard: (cardId: string) => {
        flips++;
        return model.flipCard(cardId);
      },
    };
    const seen: boolean[] = [];
    const first = await playLesson(lesson, model, {
      reducers,
      onOutput: () => seen.push(flipped(model, ALTAR.name)),
    });
    expect(first.out.status).toBe('complete');
    // It landed face down from the hand, and the script turned it up.
    expect(seen).toContain(true);
    expect(flipped(model, ALTAR.name)).toBe(false);
    expect(flips).toBe(1);

    // Resumed on the table as it now is: the card already shows the state, so nothing is sent.
    const again = await playLesson(lesson, model, { reducers });
    expect(again.out.status).toBe('complete');
    expect(flips).toBe(1);
    expect(flipped(model, ALTAR.name)).toBe(false);
  });

  it('a snapshot card with no isFlipped reads as face up', () => {
    const model = createTableModel(turnArkUp);
    const snap = model.snapshot();
    const bare: TableSnapshot = { ...snap, cards: snap.cards.map(({ isFlipped: _, ...rest }) => rest) };
    expect(findCard(bare, ark)!.isFlipped).toBeUndefined();
    const cards = indexCards(bare);
    expect(isMet({ type: 'faceDown', card: ark, down: false }, bare, cards, turnArkUp)).toBe(true);
    expect(isMet({ type: 'faceDown', card: ark, down: true }, bare, cards, turnArkUp)).toBe(false);
  });
});
