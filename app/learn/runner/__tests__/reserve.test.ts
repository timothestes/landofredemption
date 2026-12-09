// A seat's Reserve: cards dealt into zone 'reserve', never drawn, that a step
// can move to hand. Played on the in-memory table model, like the runner's
// other tests.

import { describe, expect, it } from 'vitest';
import { toDeckData } from '../../lessons/cards';
import type { Lesson, LessonCard, LessonCardType, LessonSeat } from '../../lessons/types';
import { findCard, type RunnerOutput } from '../lessonRunner';
import { seatCards } from '../seatCards';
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
const DECK_4 = card('Deck Four', 'Hero', '1', '1');
const ARK = card('Ark Fixture', 'Artifact');
const TEMPLE = card('Temple Fixture', 'Fortress');
const CHAMPION = card('Champion', 'Hero', '5', '5');
const RAIDER = card('Raider', 'Evil Character', '3', '3');
const OPP_1 = card('Opp One', 'Evil Character', '1', '1');
const OPP_2 = card('Opp Two', 'Evil Character', '1', '1');
const OPP_3 = card('Opp Three', 'Evil Character', '1', '1');
const SHRINE = card('Shrine Fixture', 'Fortress');

const ark = { seat: 0, name: ARK.name } as const;
const temple = { seat: 0, name: TEMPLE.name } as const;
const champion = { seat: 0, name: CHAMPION.name } as const;
const shrine = { seat: 1, name: SHRINE.name } as const;
const raider = { seat: 1, name: RAIDER.name } as const;

const learnerReserve = (seat: Partial<LessonSeat> = {}): LessonSeat => ({
  displayName: 'You',
  deck: [DECK_1, DECK_2, DECK_3, DECK_4],
  handSize: 1,
  reserve: [ARK, TEMPLE],
  ...seat,
});

const opponentSeat: LessonSeat = {
  displayName: 'Opponent',
  deck: [OPP_1, OPP_2, OPP_3],
  handSize: 1,
  reserve: [SHRINE],
};

const base = {
  id: 'reserve',
  learnerSeat: 0,
  firstSeat: 0,
  stopped: { text: 'Stopped.', mood: 'sad' },
} as const;

// The learner takes the Ark from the Reserve into hand. Anything else that
// leaves the Reserve is put back.
const takeArk: Lesson = {
  ...base,
  seats: [learnerReserve(), opponentSeat],
  steps: [
    {
      id: 'take-ark',
      kind: 'do',
      bubble: { text: 'Take the Ark to your hand.', mood: 'question' },
      allow: { moves: [{ card: ark, from: { zone: 'reserve', seat: 0 }, to: { zone: 'hand', seat: 0 } }] },
      expect: [{ type: 'cardInZone', card: ark, zone: 'hand', seat: 0 }],
      notThatOne: ['The Ark.'],
    },
    { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] },
  ],
};

const inReserve = (model: TableModel, name: string) =>
  model.cards().filter((c) => c.zone === 'reserve' && c.def.name === name);

describe("a seat's Reserve", () => {
  it("deals a seat's Reserve into zone 'reserve' and never draws it", async () => {
    const model = createTableModel(takeArk);
    for (const name of [ARK.name, TEMPLE.name, SHRINE.name]) {
      expect(inReserve(model, name)).toHaveLength(1);
    }
    expect(model.cards().find((c) => c.def.name === ARK.name)!.ownerSeat).toBe(0);
    expect(model.cards().find((c) => c.def.name === SHRINE.name)!.ownerSeat).toBe(1);
    for (let i = 0; i < 3; i++) await model.endTurn();
    for (const name of [ARK.name, TEMPLE.name, SHRINE.name]) {
      expect(inReserve(model, name)).toHaveLength(1);
      expect(model.cards().filter((c) => c.zone === 'hand' && c.def.name === name)).toHaveLength(0);
    }
  });

  it('toDeckData marks Reserve cards', () => {
    const parsed = JSON.parse(toDeckData([DECK_1, DECK_2], [ARK, TEMPLE])) as Array<{ cardName: string; isReserve: boolean }>;
    expect(parsed.map((c) => c.cardName)).toEqual([DECK_1.name, DECK_2.name, ARK.name, TEMPLE.name]);
    expect(parsed.map((c) => c.isReserve)).toEqual([false, false, true, true]);
    // No Reserve argument: every card is a deck card, as before.
    expect(JSON.parse(toDeckData([DECK_1])).every((c: { isReserve: boolean }) => !c.isReserve)).toBe(true);
  });

  it('a Reserve card can be an allowed move to hand, and a stray one goes back', async () => {
    const model = createTableModel(takeArk);
    const repairs: RunnerOutput[] = [];
    const { out } = await playLesson(takeArk, model, {
      onOutput: (o) => {
        if (o.next.kind === 'repair') repairs.push(o);
      },
      // Off-script first: the Temple, which the step does not allow.
      fumble: async () => {
        await model.moveCard(findCard(model.snapshot(), temple)!.id, 'hand', '', '', 0);
      },
    });
    expect(out.status).toBe('complete');
    const repair = repairs[0].next;
    expect(repair.kind === 'repair' && repair.repairs).toEqual([
      expect.objectContaining({ type: 'returnCard', toZone: 'reserve', toSeat: 0 }),
    ]);
    expect(findCard(model.snapshot(), temple)!.zone).toBe('reserve');
    expect(findCard(model.snapshot(), ark)!.zone).toBe('hand');
  });

  it('a Hero in the Reserve counts as a character and has its numbers', async () => {
    const lesson: Lesson = {
      ...base,
      firstSeat: 1,
      seats: [
        { displayName: 'You', deck: [DECK_1, DECK_2, DECK_3, DECK_4], handSize: 1, reserve: [CHAMPION] },
        { displayName: 'Opponent', deck: [RAIDER, OPP_1, OPP_2, OPP_3], handSize: 1 },
      ],
      steps: [
        {
          id: 'set-up',
          kind: 'opponent',
          phase: 'battle',
          actions: [{ type: 'attack', hero: raider }],
        },
        {
          id: 'to-hand',
          kind: 'do',
          bubble: { text: 'Take the Champion to your hand.', mood: 'question' },
          allow: { moves: [{ card: champion, from: { zone: 'reserve', seat: 0 }, to: { zone: 'hand', seat: 0 } }] },
          expect: [{ type: 'cardInZone', card: champion, zone: 'hand', seat: 0 }],
          notThatOne: ['The Champion.'],
        },
        {
          id: 'block',
          kind: 'do',
          bubble: { text: 'Block with the Champion.', mood: 'question' },
          allow: { moves: [{ card: champion, from: { zone: 'hand', seat: 0 }, to: { zone: 'battle', seat: 0 } }] },
          expect: [{ type: 'battleWinning', seat: 0 }],
          notThatOne: ['The Champion.'],
        },
        { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] },
      ],
    };
    const model = createTableModel(lesson);
    const { out } = await playLesson(lesson, model);
    expect(out.status).toBe('complete');
    expect(findCard(model.snapshot(), champion)!.zone).toBe('battle');
  });

  it('a lesson with no reserve field is unchanged', () => {
    const seat: LessonSeat = { displayName: 'You', deck: [DECK_1, DECK_2], handSize: 1 };
    expect(seatCards(seat)).toEqual(seat.deck);
    expect(seatCards(learnerReserve())).toEqual([DECK_1, DECK_2, DECK_3, DECK_4, ARK, TEMPLE]);
  });
});
