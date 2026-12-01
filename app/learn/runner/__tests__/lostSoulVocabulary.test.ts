// The parts of the script vocabulary the Lost Souls lesson needs: a soul
// taken from anywhere in a deck (Samuel's search), Lost Soul tokens (Harvest
// Time), cards that share a name, and a soul chooser that offers only some
// souls. Played on the in-memory table model, like the runner's other tests.

import { describe, expect, it } from 'vitest';
import type { Lesson, LessonCard, LessonCardType } from '../../lessons/types';
import {
  expectedDeck,
  findCard,
  finishOpponentStep,
  failLesson,
  noteMiss,
  runLesson,
  startProgress,
  type LessonProgress,
  type RunnerOutput,
} from '../lessonRunner';
import { runOpponentAction, runRepairs } from '../opponentDriver';
import { SOUL_TOKEN_NAME } from '../repeatedNames';
import { createTableModel, type TableModel } from '../tableModel';
import { learnerActs, playLesson } from './playLesson';

const card = (name: string, type: LessonCardType, strength = '', toughness = ''): LessonCard => ({
  key: name.toLowerCase().replace(/[^a-z]+/g, '-'),
  name,
  type,
  brigade: type === 'Hero' ? 'Gold' : type === 'Evil Character' ? 'Black' : '',
  strength,
  toughness,
  alignment: type === 'Hero' || type === 'Dominant' ? 'Good' : type === 'Lost Soul' ? 'Neutral' : 'Evil',
  reference: '',
  ability: '',
  identifier: '',
  cardSet: 'Lesson',
  cardImgFile: '',
});

const SAMUEL = card('Samuel', 'Hero', '4', '4');
const HARVEST = card('Harvest Time', 'Dominant');
const GIDEON = card('Gideon', 'Hero', '6', '6');
const ARCHER = card('Archer', 'Evil Character', '3', '5');
const BENAIAH = card('Benaiah', 'Hero', '8', '8');
const GOVERNORS = card('Governors', 'Evil Character', '2', '4');
const LOST_BOY = card('Lost Soul "Lost Boy"', 'Lost Soul');
const FILLER = card('Filler', 'Hero', '1', '1');

const theirs = (name: string) => ({ seat: 1, name }) as const;
const token = (seat: 0 | 1, n: number) => ({ seat, name: n === 1 ? SOUL_TOKEN_NAME : `${SOUL_TOKEN_NAME} #${n}` }) as const;
const theirBondage = { zone: 'land-of-bondage', seat: 1 } as const;
const myRedemption = { zone: 'land-of-redemption', seat: 0 } as const;

// The script takes Lost Boy from the middle of their deck, then makes three
// tokens on each side, and the learner takes their second token.
const souls: Lesson = {
  id: 'souls',
  learnerSeat: 0,
  firstSeat: 0,
  seats: [
    { displayName: 'You', deck: [SAMUEL, HARVEST, GIDEON, FILLER], handSize: 3 },
    { displayName: 'Opponent', deck: [ARCHER, BENAIAH, GOVERNORS, LOST_BOY, FILLER], handSize: 2 },
  ],
  stopped: { text: 'Stopped.', mood: 'sad' },
  steps: [
    {
      id: 'search',
      kind: 'opponent',
      abilityEffect: true,
      bubble: { text: 'Samuel finds a Lost Soul in their deck.', mood: 'happy' },
      actions: [{ type: 'soulFromDeck', card: theirs(LOST_BOY.name) }],
    },
    {
      id: 'harvest',
      kind: 'opponent',
      abilityEffect: true,
      bubble: { text: 'Three tokens on each side.', mood: 'happy' },
      actions: [
        { type: 'soulTokens', seat: 0, count: 3 },
        { type: 'soulTokens', seat: 1, count: 3 },
      ],
    },
    {
      id: 'take',
      kind: 'do',
      bubble: { text: 'Take one of their tokens.', mood: 'question' },
      allow: { moves: [{ card: token(1, 2), from: theirBondage, to: myRedemption }] },
      expect: [{ type: 'souls', seat: 0, count: 1 }],
      notThatOne: ['A token.'],
    },
    { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] },
  ],
};

const tokensOf = (model: TableModel, seat: 0 | 1) =>
  model.snapshot().cards.filter((c) => c.homeSeat === seat && c.name.startsWith(SOUL_TOKEN_NAME));

class Stop extends Error {}

async function playTo(lesson: Lesson, stepId: string, model = createTableModel(lesson)): Promise<{ model: TableModel; out: RunnerOutput }> {
  let reached: RunnerOutput | null = null;
  await playLesson(lesson, model, {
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

/** Carries out whatever the runner asks for until it waits on the learner. */
async function settle(lesson: Lesson, model: TableModel, progress: LessonProgress): Promise<RunnerOutput> {
  for (let i = 0; i < 50; i++) {
    const out = runLesson(lesson, progress, model.snapshot());
    progress = out.progress;
    if (out.next.kind === 'wait') return out;
    if (out.next.kind === 'linger') {
      progress = finishOpponentStep(lesson, progress);
      continue;
    }
    const result =
      out.next.kind === 'repair'
        ? await runRepairs(out.next.repairs, model)
        : await runOpponentAction(out.next.action, model);
    if (result.status === 'rejected') progress = failLesson(progress, result.failure);
  }
  throw new Error('did not settle');
}

describe('Lost Soul tokens', () => {
  it('are made three to a side, and numbered on the table by the order they were made', async () => {
    const { model } = await playTo(souls, 'take');
    for (const seat of [0, 1] as const) {
      const made = tokensOf(model, seat);
      expect(made.map((c) => c.name).sort()).toEqual([SOUL_TOKEN_NAME, `${SOUL_TOKEN_NAME} #2`, `${SOUL_TOKEN_NAME} #3`]);
      expect(made.every((c) => c.zone === 'land-of-bondage' && c.ownerSeat === seat)).toBe(true);
    }
  });

  it('are not made again when the lesson is picked up with some already there', async () => {
    const model = createTableModel(souls);
    await model.spawnLostSoul(1);
    const harvest = souls.steps.findIndex((s) => s.id === 'harvest');
    await settle(souls, model, { ...startProgress(), stepIndex: harvest });
    expect(tokensOf(model, 0)).toHaveLength(3);
    expect(tokensOf(model, 1)).toHaveLength(3);
  });

  it('can each be named by a step: the second of theirs is the one the learner may take', async () => {
    const { model, out } = await playTo(souls, 'take');
    const second = findCard(model.snapshot(), token(1, 2))!;
    expect(out.gate.moves.map((m) => m.cardId)).toEqual([second.id]);
    await learnerActs(model, out.gate);
    expect(findCard(model.snapshot(), token(1, 2))?.zone).toBe('land-of-redemption');
    // The other two keep their names: the numbers follow the order made, not where a card is.
    expect(findCard(model.snapshot(), token(1, 1))?.zone).toBe('land-of-bondage');
    expect(findCard(model.snapshot(), token(1, 3))?.zone).toBe('land-of-bondage');
  });

  it('let the whole lesson play to the end', async () => {
    const model = createTableModel(souls);
    const { out } = await playLesson(souls, model);
    expect(out.status).toBe('complete');
  });
});

describe('a soul taken from a deck', () => {
  it('goes to its owner\'s Land of Bondage from wherever it lay in the deck', async () => {
    const { model } = await playTo(souls, 'take');
    const boy = findCard(model.snapshot(), theirs(LOST_BOY.name))!;
    expect(boy.zone).toBe('land-of-bondage');
    expect(boy.ownerSeat).toBe(1);
  });

  it('is gone from the script\'s idea of the deck, so nothing puts it back', async () => {
    const harvest = souls.steps.findIndex((s) => s.id === 'harvest');
    expect(expectedDeck(souls, harvest, 1)).not.toContain(LOST_BOY.name);
    expect(expectedDeck(souls, harvest, 1)).toContain(FILLER.name);
    const { out } = await playTo(souls, 'take');
    expect(out.next.kind).toBe('wait');
  });
});

// Benaiah attacks and wins; the learner gives up a soul, and only Prisoner may
// go (Not by Might, dealt first, is protected from him).
const NOT_BY_MIGHT = card('Lost Soul "Not by Might"', 'Lost Soul');
const PRISONER = card('Lost Soul "Prisoner"', 'Lost Soul');
const notByMight = { seat: 0, name: NOT_BY_MIGHT.name } as const;
const prisoner = { seat: 0, name: PRISONER.name } as const;
const OWN_LINE = 'Benaiah cannot take that one.';

const give: Lesson = {
  id: 'give',
  learnerSeat: 0,
  firstSeat: 1,
  seats: [
    { displayName: 'You', deck: [NOT_BY_MIGHT, PRISONER, SAMUEL, GIDEON, FILLER], handSize: 2 },
    { displayName: 'Opponent', deck: [BENAIAH, ARCHER, FILLER], handSize: 2 },
  ],
  stopped: { text: 'Stopped.', mood: 'sad' },
  steps: [
    { id: 'attack', kind: 'opponent', phase: 'battle', actions: [{ type: 'attack', hero: theirs(BENAIAH.name) }] },
    {
      id: 'lost',
      kind: 'do',
      bubble: { text: 'Choose Battle Lost.', mood: 'question' },
      allow: { controls: ['battle-lost'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Battle Lost.'],
    },
    {
      id: 'give',
      kind: 'do',
      bubble: { text: 'Give up Prisoner.', mood: 'question' },
      allow: { controls: ['soul-chooser'], souls: [prisoner] },
      expect: [{ type: 'cardInZone', card: prisoner, zone: 'land-of-redemption', seat: 1 }],
      notThatOne: ['Prisoner.'],
      notThisCard: [{ card: notByMight, line: OWN_LINE }],
    },
    { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] },
  ],
};

describe('a soul chooser that offers only some souls', () => {
  it('names the souls the learner may give up', async () => {
    const { model, out } = await playTo(give, 'give');
    expect(out.gate.controls).toEqual(['soul-chooser']);
    expect(out.gate.souls).toEqual([findCard(model.snapshot(), prisoner)!.id]);
  });

  it('answers a try at a soul it does not offer with that soul\'s own line', async () => {
    const { model, out } = await playTo(give, 'give');
    const tried = noteMiss(out.progress, findCard(model.snapshot(), notByMight)!.id);
    expect(runLesson(give, tried, model.snapshot()).tutor?.text).toBe(OWN_LINE);
  });

  it('is followed by the test learner, who gives up Prisoner and not the soul dealt first', async () => {
    const model = createTableModel(give);
    const { out } = await playLesson(give, model);
    expect(out.status).toBe('complete');
    expect(findCard(model.snapshot(), prisoner)?.zone).toBe('land-of-redemption');
    expect(findCard(model.snapshot(), notByMight)?.zone).toBe('land-of-bondage');
  });
});
