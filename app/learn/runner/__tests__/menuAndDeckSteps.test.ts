// The parts of the script vocabulary the third lesson needs: a card's menu
// the learner opens for one item (Bottom of Deck, or the "Negated" note), a
// note as a step's goal, cards the script takes out of a deck (a draw, or a
// discard from the deck), and a line's gesture hint. Played on the in-memory
// table model, like the runner's other tests.

import { describe, expect, it } from 'vitest';
import type { Lesson, LessonCard, LessonCardType, Step } from '../../lessons/types';
import { expectedDeck, findCard, runLesson, startProgress, type RunnerOutput } from '../lessonRunner';
import { runOpponentAction } from '../opponentDriver';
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

const TALL = card('Tall', 'Evil Character', '9', '9');
const BRICKS = card('Bricks', 'EE', '2', '4');
const FILLER_1 = card('Filler One', 'Evil Character', '1', '1');
const FILLER_2 = card('Filler Two', 'Evil Character', '1', '1');
const BENAIAH = card('Benaiah', 'Hero', '8', '8');
const RAIDERS = card('Raiders', 'Evil Character', '7', '6');
const TOP_1 = card('Top One', 'Hero', '1', '1');
const TOP_2 = card('Top Two', 'Hero', '1', '1');
const NEXT_1 = card('Next One', 'Hero', '1', '1');
const NEXT_2 = card('Next Two', 'Hero', '1', '1');
const DEEP = card('Deep', 'Hero', '1', '1');

const tall = { seat: 0, name: TALL.name } as const;
const bricks = { seat: 0, name: BRICKS.name } as const;
const benaiah = { seat: 1, name: BENAIAH.name } as const;
const raiders = { seat: 1, name: RAIDERS.name } as const;
const top1 = { seat: 1, name: TOP_1.name } as const;
const top2 = { seat: 1, name: TOP_2.name } as const;
const next1 = { seat: 1, name: NEXT_1.name } as const;
const next2 = { seat: 1, name: NEXT_2.name } as const;

const theirBattle = { zone: 'battle', seat: 1 } as const;
const theirTerritory = { zone: 'territory', seat: 1 } as const;

// Benaiah attacks and Tall blocks. The learner puts Benaiah under his deck
// from the card menu, the opponent draws two and discards the next two from
// its deck, and the learner writes "Negated" on Raiders in its territory.
const lesson: Lesson = {
  id: 'menu',
  learnerSeat: 0,
  firstSeat: 1,
  seats: [
    { displayName: 'You', deck: [TALL, BRICKS, FILLER_1, FILLER_2], handSize: 2 },
    { displayName: 'Opponent', deck: [BENAIAH, RAIDERS, TOP_1, TOP_2, NEXT_1, NEXT_2, DEEP], handSize: 2 },
  ],
  stopped: { text: 'Stopped.', mood: 'sad' },
  steps: [
    {
      id: 'set-up',
      kind: 'opponent',
      phase: 'battle',
      actions: [
        { type: 'playToTerritory', card: raiders },
        { type: 'attack', hero: benaiah },
      ],
    },
    {
      id: 'block',
      kind: 'do',
      bubble: { text: 'Block with Tall.', mood: 'question' },
      allow: { moves: [{ card: tall, from: { zone: 'hand', seat: 0 }, to: { zone: 'battle', seat: 0 } }] },
      expect: [{ type: 'cardInBattle', card: tall, side: 0 }],
      notThatOne: ['Tall.'],
    },
    {
      id: 'underdeck',
      kind: 'do',
      leavesBattleByAbility: [benaiah],
      bubble: { text: "Put Benaiah under their deck.", mood: 'question', pointAt: { kind: 'card', card: benaiah }, hint: 'card-menu' },
      allow: { menu: [{ card: benaiah, from: theirBattle, item: 'bottom-of-deck' }] },
      expect: [{ type: 'cardInZone', card: benaiah, zone: 'deck', seat: 1 }],
      notThatOne: ['Benaiah, under their deck.'],
    },
    {
      id: 'draw-two',
      kind: 'opponent',
      abilityEffect: true,
      actions: [{ type: 'fromDeck', cards: [top1, top2], to: 'hand' }],
    },
    {
      id: 'discard-two',
      kind: 'opponent',
      abilityEffect: true,
      actions: [{ type: 'fromDeck', cards: [next1, next2], to: 'discard' }],
    },
    {
      id: 'mark',
      kind: 'do',
      bubble: { text: 'Mark Raiders as negated.', mood: 'question', pointAt: { kind: 'card', card: raiders } },
      allow: { menu: [{ card: raiders, from: theirTerritory, item: 'negated' }] },
      expect: [{ type: 'note', card: raiders, text: 'Negated' }],
      notThatOne: ['Raiders.'],
    },
    { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] },
  ],
};

const at = (model: TableModel, ref: { seat: 0 | 1; name: string }) => findCard(model.snapshot(), ref)!;

class Stop extends Error {}

/** The model and the runner's answer once `stepId` is waiting on the learner. */
async function playTo(l: Lesson, stepId: string): Promise<{ model: TableModel; out: RunnerOutput }> {
  const model = createTableModel(l);
  let reached: RunnerOutput | null = null;
  await playLesson(l, model, {
    onOutput: (out) => {
      if (!reached && out.stepId === stepId && out.next.kind === 'wait') {
        reached = out;
        throw new Stop();
      }
    },
  }).catch((e) => {
    if (!(e instanceof Stop)) throw e;
  });
  if (!reached) throw new Error(`never reached ${stepId}`);
  return { model, out: reached };
}

describe('a card menu the learner opens for one item', () => {
  it('opens Bottom of Deck for the one card as a menu only: the card itself is not to be picked up', async () => {
    const { model, out } = await playTo(lesson, 'underdeck');
    const id = at(model, benaiah).id;
    expect(out.gate.menus).toEqual([{ cardId: id, items: ['bottom-of-deck'] }]);
    expect(out.gate.moves).toEqual([]);
    expect(out.gate.notes).toEqual([]);
    expect(out.tutor?.hint).toBe('card-menu');
  });

  it('moves on once the card is under its deck, with nothing put back', async () => {
    const { model, out } = await playTo(lesson, 'underdeck');
    await model.moveCardToBottomOfDeck(at(model, benaiah).id);
    const after = runLesson(lesson, out.progress, model.snapshot());
    expect(after.stepId).not.toBe('underdeck');
    expect(after.next.kind).not.toBe('repair');
    const deck = model.cards().filter((c) => c.zone === 'deck' && c.ownerSeat === 1).sort((a, b) => a.zoneIndex - b.zoneIndex);
    expect(deck[deck.length - 1].def.name).toBe('Benaiah');
  });

  it('opens the "Negated" note for the one card, and moves on when it is written however it is spaced', async () => {
    const { model, out } = await playTo(lesson, 'mark');
    const id = at(model, raiders).id;
    expect(out.gate.menus).toEqual([{ cardId: id, items: ['negated'] }]);
    expect(out.gate.notes).toEqual([{ cardId: id, text: 'Negated' }]);
    expect(out.gate.moves).toEqual([]);
    expect(out.tutor?.hint).toBeNull();
    await model.setNote(id, ' negated ');
    expect(runLesson(lesson, out.progress, model.snapshot()).stepId).toBe('done');
  });

  it('has no menu on a line that does not ask for one', async () => {
    const { out } = await playTo(lesson, 'block');
    expect(out.gate.menus).toEqual([]);
    expect(out.gate.notes).toEqual([]);
  });
});

describe('cards the script takes out of a deck', () => {
  it('draws the named cards and discards the next ones, and the script\'s deck follows', async () => {
    const { model, out } = await playTo(lesson, 'mark');
    expect(out.next.kind).toBe('wait');
    expect([top1, top2].map((r) => at(model, r).zone)).toEqual(['hand', 'hand']);
    expect([next1, next2].map((r) => at(model, r).zone)).toEqual(['discard', 'discard']);
    const markIndex = lesson.steps.findIndex((s) => s.id === 'mark');
    // Benaiah, sent under the deck from the card menu, is at its bottom.
    expect(expectedDeck(lesson, markIndex, 1)).toEqual(['Deep', 'Benaiah']);
  });

  it('plays the whole lesson with nothing to put right', async () => {
    const model = createTableModel(lesson);
    const { out, trace } = await playLesson(lesson, model);
    expect(out.status).toBe('complete');
    expect(trace.filter((t) => t.next.kind === 'repair')).toEqual([]);
    expect(at(model, benaiah).zone).toBe('deck');
    expect(at(model, raiders).note).toBe('Negated');
  });

  it('does not send a card again that a reload finds already drawn', async () => {
    const model = createTableModel(lesson);
    // One card of the draw is already in hand when the step is picked up.
    await model.moveCard(at(model, top1).id, 'hand', '', '', 1);
    const step = lesson.steps.findIndex((s) => s.id === 'draw-two');
    const answer = runLesson(lesson, { ...startProgress(), stepIndex: step }, model.snapshot());
    expect(answer.next).toMatchObject({
      kind: 'opponent',
      action: { type: 'fromDeck', cardIds: [at(model, top2).id], toZone: 'hand', seat: 1 },
    });
  });
});

describe('the gesture hint', () => {
  it('stays on the "not that one" line, which asks for the same thing', async () => {
    const { model, out } = await playTo(lesson, 'underdeck');
    const missed = runLesson(lesson, { ...out.progress, missCount: 1 }, model.snapshot());
    expect(missed.tutor?.text).toBe('Benaiah, under their deck.');
    expect(missed.tutor?.hint).toBe('card-menu');
  });
});

describe('a step with no hint', () => {
  it('gives the line no hint', async () => {
    const plain: Lesson = { ...lesson, steps: lesson.steps.map((s): Step => (s.id === 'underdeck' && s.kind === 'do' ? { ...s, bubble: { ...s.bubble, hint: undefined } } : s)) };
    const { out } = await playTo(plain, 'underdeck');
    expect(out.tutor?.hint).toBeNull();
  });
});

// The fourth lesson's Pillar of Fire: the opponent's script puts one of the
// learner's cards in battle on the bottom of the learner's deck.
describe('a card the script puts under a deck', () => {
  const LONE = card('Lone', 'Hero', '8', '8');
  const lone = { seat: 1, name: LONE.name } as const;
  const scripted: Lesson = {
    id: 'underdeck',
    learnerSeat: 0,
    firstSeat: 1,
    seats: [
      { displayName: 'You', deck: [TALL, BRICKS, FILLER_1, FILLER_2, DEEP], handSize: 2 },
      { displayName: 'Opponent', deck: [LONE, TOP_1, TOP_2, NEXT_1, NEXT_2], handSize: 1 },
    ],
    stopped: { text: 'Stopped.', mood: 'sad' },
    steps: [
      { id: 'attack', kind: 'opponent', phase: 'battle', actions: [{ type: 'attack', hero: lone }] },
      {
        id: 'block',
        kind: 'do',
        bubble: { text: 'Block with Tall.', mood: 'question' },
        allow: { moves: [{ card: tall, from: { zone: 'hand', seat: 0 }, to: { zone: 'battle', seat: 0 } }] },
        expect: [{ type: 'cardInBattle', card: tall, side: 0 }],
        notThatOne: ['Tall.'],
      },
      {
        id: 'bricks',
        kind: 'do',
        bubble: { text: 'Play Bricks.', mood: 'question' },
        allow: { moves: [{ card: bricks, from: { zone: 'hand', seat: 0 }, to: { zone: 'battle', seat: 0 } }] },
        expect: [{ type: 'cardInBattle', card: bricks, side: 0 }],
        notThatOne: ['Bricks.'],
      },
      { id: 'under', kind: 'opponent', actions: [{ type: 'underdeck', card: bricks }] },
      {
        id: 'after',
        kind: 'do',
        bubble: { text: 'Choose End Battle.', mood: 'question' },
        allow: { controls: ['end-battle'] },
        expect: [{ type: 'battle', state: 'none' }],
        notThatOne: ['End Battle.'],
      },
      { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] },
    ],
  };

  it('is sent once, as Bottom of Deck, and lands under the deck of the seat it was dealt to', async () => {
    const { model, out } = await playTo(scripted, 'after');
    const deck = model.cards().filter((c) => c.zone === 'deck' && c.ownerSeat === 0).sort((a, b) => a.zoneIndex - b.zoneIndex);
    expect(deck.map((c) => c.def.name)).toEqual(['Filler One', 'Filler Two', 'Deep', 'Bricks']);
    // Applied already: asking again sends nothing.
    const step = scripted.steps.findIndex((s) => s.id === 'under');
    const again = runLesson(scripted, { ...out.progress, stepIndex: step }, model.snapshot());
    expect(again.next.kind).not.toBe('opponent');
  });

  it('is in the script\'s idea of that deck from the next step on, so nothing is put right', async () => {
    const under = scripted.steps.findIndex((s) => s.id === 'under');
    expect(expectedDeck(scripted, under, 0)).toEqual(['Filler One', 'Filler Two', 'Deep']);
    expect(expectedDeck(scripted, under + 1, 0)).toEqual(['Filler One', 'Filler Two', 'Deep', 'Bricks']);
    const model = createTableModel(scripted);
    const { out, trace } = await playLesson(scripted, model, {
      // A stray draw before every learner step is put back on top, under-decked card and all.
      fumble: (o) => {
        const names = model.cards().filter((c) => c.zone === 'deck' && c.ownerSeat === 0).sort((a, b) => a.zoneIndex - b.zoneIndex).map((c) => c.def.name);
        expect(names, o.stepId ?? '').toEqual(expectedDeck(scripted, o.progress.stepIndex, 0));
        model.draw(0, 1);
      },
    });
    expect(out.status).toBe('complete');
    expect(trace.filter((t) => t.next.kind === 'repair' && t.next.repairs.some((r) => r.type !== 'toTopOfDeck'))).toEqual([]);
  });

  it('turns into one call of the card menu\'s Bottom of Deck', async () => {
    const model = createTableModel(scripted);
    const id = at(model, bricks).id;
    const calls: string[] = [];
    const result = await runOpponentAction({ type: 'underdeck', cardId: id }, { ...model, moveCardToBottomOfDeck: async (cardId: string) => { calls.push(cardId); } });
    expect(result).toEqual({ status: 'done' });
    expect(calls).toEqual([id]);
  });
});

describe("a card's own ability, chosen from its menu", () => {
  // The script's "discard the next two" done instead by the learner, from
  // Tall's menu, as Cruel Taskmaster's ability is in the third lesson.
  const fromMenu: Lesson = {
    ...lesson,
    steps: lesson.steps.map((s): Step => (s.id !== 'discard-two' ? s : {
      id: 'discard-two',
      kind: 'do',
      bubble: { text: "Use Tall's ability.", mood: 'question', pointAt: { kind: 'card', card: tall }, hint: 'card-menu' },
      allow: { menu: [{ card: tall, from: { zone: 'battle', seat: 0 }, item: 'ability', discards: [next1, next2] }] },
      expect: [next1, next2].map((c) => ({ type: 'cardInZone', card: c, zone: 'discard', seat: 1 }) as const),
      notThatOne: ["Tall's ability."],
    })),
  };

  it("opens the card's menu for its ability, with the moves the ability makes", async () => {
    const { model, out } = await playTo(fromMenu, 'discard-two');
    expect(out.gate.menus).toEqual([{ cardId: at(model, tall).id, items: ['ability'] }]);
    expect(out.gate.moves).toEqual([
      { cardId: at(model, next1).id, cardName: 'Next One', to: [{ zone: 'discard', seat: 1 }] },
      { cardId: at(model, next2).id, cardName: 'Next Two', to: [{ zone: 'discard', seat: 1 }] },
    ]);
  });

  it("drops the cards from the script's deck, and plays through with nothing to put right", async () => {
    const markIndex = fromMenu.steps.findIndex((s) => s.id === 'mark');
    expect(expectedDeck(fromMenu, markIndex, 1)).toEqual(['Deep', 'Benaiah']);
    const model = createTableModel(fromMenu);
    const { out, trace } = await playLesson(fromMenu, model);
    expect(out.status).toBe('complete');
    expect(trace.filter((t) => t.next.kind === 'repair')).toEqual([]);
    expect([next1, next2].map((r) => at(model, r).zone)).toEqual(['discard', 'discard']);
  });
});

describe("a card's ability that searches the far seat's deck (Samuel's)", () => {
  // In place of the script's discards, the learner uses Tall's ability to take
  // Next Two from the middle of their deck into their Land of Bondage. The
  // search shuffles their deck as it closes.
  const theirBondage = { zone: 'land-of-bondage', seat: 1 } as const;
  // The step after a search is a `say` step: there the runner puts the
  // shuffled deck back without a word (on a `do` step a repair is a miss).
  const searching: Lesson = {
    ...lesson,
    steps: lesson.steps.flatMap((s): Step[] => (s.id !== 'discard-two' ? [s] : [
      {
        id: 'discard-two',
        kind: 'do',
        bubble: { text: "Use Tall's ability.", mood: 'question', pointAt: { kind: 'card', card: tall }, hint: 'card-menu' },
        allow: { menu: [{ card: tall, from: { zone: 'battle', seat: 0 }, item: 'ability', search: { card: next2, to: theirBondage } }] },
        expect: [
          { type: 'cardInZone', card: next2, zone: 'land-of-bondage', seat: 1 },
          { type: 'request', zone: 'deck', from: 0, state: 'none' },
        ],
        notThatOne: ["Tall's ability."],
      },
      { id: 'search-rule', kind: 'say', bubbles: [{ text: 'Their deck was shuffled.', mood: 'happy' }] },
    ])),
  };
  const markIndex = searching.steps.findIndex((s) => s.id === 'mark');

  it('opens the menu for the ability, with the one move the search makes', async () => {
    const { model, out } = await playTo(searching, 'discard-two');
    expect(out.gate.menus).toEqual([{ cardId: at(model, tall).id, items: ['ability'] }]);
    expect(out.gate.moves).toEqual([{ cardId: at(model, next2).id, cardName: 'Next Two', to: [theirBondage] }]);
    expect(out.gate.search).toBe(at(model, next2).id);
  });

  it("drops the card from the script's deck", () => {
    expect(expectedDeck(searching, markIndex, 1)).toEqual(['Next One', 'Deep', 'Benaiah']);
  });

  it('puts their shuffled deck back in written order on the next step, without a word', async () => {
    const { model, out: there } = await playTo(searching, 'discard-two');
    await model.moveCard(at(model, next2).id, 'land-of-bondage', '', '', 1);
    // The search closes with a shuffle: Deep comes to the top.
    await model.moveCardToTopOfDeck(at(model, { seat: 1, name: 'Deep' }).id);
    const { out, trace } = await playLesson(searching, model, { start: there.progress });
    expect(out.status).toBe('complete');
    const repairs = trace.filter((t) => t.next.kind === 'repair');
    expect(repairs.length).toBeGreaterThan(0);
    expect(repairs.map((t) => [t.stepId, t.next.kind === 'repair' && t.next.silent])).toEqual([['search-rule', true]]);
    const deck = model.snapshot().cards
      .filter((c) => c.zone === 'deck' && c.ownerSeat === 1)
      .sort((a, b) => a.zoneIndex - b.zoneIndex)
      .map((c) => c.name);
    expect(deck).toEqual(expectedDeck(searching, markIndex, 1));
  });
});
