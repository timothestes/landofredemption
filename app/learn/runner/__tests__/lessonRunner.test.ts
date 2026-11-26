import { describe, expect, it } from 'vitest';
import {
  ASAHEL, GIDEON, JOAB, JONATHAN, LOST_SOUL_WIDOW, OTHNIEL, PHARAOH, SAMSON, SAMUEL, STRENGTH, TASKMASTER,
} from '../../lessons/firstBattle/cards';
import type { Lesson, TableSnapshot } from '../../lessons/types';
import {
  canDropOn,
  canPickUp,
  expectedDeck,
  failLesson,
  findCard,
  isControlLive,
  nextBubble,
  noteMiss,
  runLesson,
  startProgress,
  type LessonProgress,
  type RunnerOutput,
} from '../lessonRunner';
import { runOpponentAction, runRepairs, type LessonReducers } from '../opponentDriver';
import { createTableModel, type TableModel } from '../tableModel';
import { playLesson } from './playLesson';

const othniel = { seat: 0, name: OTHNIEL.name } as const;
const asahel = { seat: 1, name: ASAHEL.name } as const;

// A short lesson with one of everything.
const mini: Lesson = {
  id: 'mini',
  learnerSeat: 0,
  firstSeat: 0,
  seats: [
    // Opening hand: Othniel. Next turn's draw: Samuel, Gideon, Samson.
    { displayName: 'You', deck: [OTHNIEL, SAMUEL, GIDEON, SAMSON, STRENGTH], handSize: 1 },
    // Opening hand: Asahel (the soul goes to the Land of Bondage). Next draw: Joab, Jonathan, Pharaoh.
    { displayName: 'Opponent', deck: [LOST_SOUL_WIDOW, ASAHEL, JOAB, JONATHAN, PHARAOH, TASKMASTER], handSize: 1 },
  ],
  stopped: { text: 'Stopped.', mood: 'sad' },
  steps: [
    {
      id: 'hello',
      kind: 'say',
      bubbles: [
        { text: 'Hello.', mood: 'excited' },
        { text: 'This is Othniel.', mood: 'happy', pointAt: { kind: 'card', card: othniel } },
      ],
    },
    {
      id: 'place',
      kind: 'do',
      phase: 'preparation',
      bubble: { text: 'Put Othniel in your territory.', mood: 'question', pointAt: { kind: 'card', card: othniel } },
      allow: { moves: [{ card: othniel, from: { zone: 'hand', seat: 0 }, to: { zone: 'territory', seat: 0 } }] },
      expect: [{ type: 'cardInZone', card: othniel, zone: 'territory', seat: 0 }],
      notThatOne: ['Not that one.', 'Othniel.'],
    },
    {
      id: 'attack',
      kind: 'do',
      phase: 'battle',
      bubble: { text: 'Put Othniel into battle.', mood: 'question' },
      allow: { moves: [{ card: othniel, from: { zone: 'territory', seat: 0 }, to: { zone: 'battle', seat: 0 } }] },
      expect: [{ type: 'cardInBattle', card: othniel, side: 0 }],
      notThatOne: ['Not that one.', 'Othniel.'],
    },
    {
      id: 'end',
      kind: 'do',
      bubble: { text: 'End your turn.', mood: 'question', pointAt: { kind: 'control', control: 'end-turn' } },
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: 1 }],
      notThatOne: ['End your turn.', 'End Turn.'],
    },
    {
      id: 'opponent',
      kind: 'opponent',
      phase: 'preparation',
      bubble: { text: 'Their turn.', mood: 'surprised' },
      actions: [{ type: 'playToTerritory', card: asahel }, { type: 'endTurn' }],
    },
    { id: 'after', kind: 'say', bubbles: [{ text: 'Your turn again.', mood: 'happy' }] },
    { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'excited' }, learned: [], note: '' },
  ],
};

const id = (model: TableModel, ref: { seat: 0 | 1; name: string }) => findCard(model.snapshot(), ref)!.id;
const zoneOf = (model: TableModel, ref: { seat: 0 | 1; name: string }) => findCard(model.snapshot(), ref)!.zone;
const deckOf = (model: TableModel, seat: 0 | 1) =>
  model.cards().filter((c) => c.zone === 'deck' && c.ownerSeat === seat).sort((a, b) => a.zoneIndex - b.zoneIndex).map((c) => c.def.name);

/** Evaluates, carrying out phase changes, opponent actions and repairs, until the runner waits. */
async function settle(model: TableModel, progress: LessonProgress, reducers: LessonReducers = model): Promise<RunnerOutput> {
  for (let i = 0; i < 50; i++) {
    const out = runLesson(mini, progress, model.snapshot());
    progress = out.progress;
    if (out.next.kind === 'wait') return out;
    const result =
      out.next.kind === 'repair'
        ? await runRepairs(out.next.repairs, reducers)
        : await runOpponentAction(out.next.action, reducers);
    if (result.status === 'rejected') progress = failLesson(progress, result.failure);
  }
  throw new Error('did not settle');
}

/** Progress and model at the start of a step, having played the lesson up to it. */
async function playTo(stepId: string): Promise<{ model: TableModel; out: RunnerOutput }> {
  const model = createTableModel(mini);
  let reached: RunnerOutput | null = null;
  await playLesson(mini, model, {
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
class Stop extends Error {}

describe('lesson runner: before the deal', () => {
  it('waits, with nothing allowed', () => {
    const empty: TableSnapshot = { cards: [], turnSeat: 0, phase: 'draw', battleState: '', battleCardRelW: 0 };
    const out = runLesson(mini, startProgress(), empty);
    expect(out.status).toBe('loading');
    expect(out.tutor).toBeNull();
    expect(out.gate).toEqual({ moves: [], controls: [] });
    expect(out.next).toEqual({ kind: 'wait' });
  });
});

describe('lesson runner: say', () => {
  it('shows one bubble at a time and moves on after Next on the last', async () => {
    const model = createTableModel(mini);
    let out = await settle(model, startProgress());
    expect(out.status).toBe('say');
    expect(out.tutor).toEqual({ text: 'Hello.', mood: 'excited', pointing: false, showNext: true });
    expect(out.highlight).toBeNull();
    expect(out.gate).toEqual({ moves: [], controls: [] });

    out = await settle(model, nextBubble(mini, out.progress));
    expect(out.tutor).toEqual({ text: 'This is Othniel.', mood: 'happy', pointing: true, showNext: true });
    expect(out.highlight).toEqual({ kind: 'card', cardId: id(model, othniel), card: othniel });

    out = await settle(model, nextBubble(mini, out.progress));
    expect(out.stepId).toBe('place');
    expect(out.status).toBe('do');
  });

  it('ignores Next outside a say step', async () => {
    const { out } = await playTo('place');
    expect(nextBubble(mini, out.progress)).toBe(out.progress);
  });
});

describe('lesson runner: do', () => {
  it('sets the step\'s phase before asking the learner for anything', async () => {
    const model = createTableModel(mini);
    const atPlace = nextBubble(mini, nextBubble(mini, (await settle(model, startProgress())).progress));
    const out = runLesson(mini, atPlace, model.snapshot());
    expect(out.next).toEqual({ kind: 'setPhase', action: { type: 'setPhase', phase: 'preparation' } });
    expect(out.gate).toEqual({ moves: [], controls: [] });
  });

  it('allows only what the step names', async () => {
    const { model, out } = await playTo('place');
    expect(model.snapshot().phase).toBe('preparation');
    expect(out.tutor).toEqual({ text: 'Put Othniel in your territory.', mood: 'question', pointing: true, showNext: false });
    expect(out.gate).toEqual({
      moves: [{ cardId: id(model, othniel), cardName: 'Othniel', to: [{ zone: 'territory', seat: 0 }] }],
      controls: [],
    });
    expect(canPickUp(out.gate, id(model, othniel))).toBe(true);
    expect(canDropOn(out.gate, id(model, othniel), 'territory', 0)).toBe(true);
    expect(canDropOn(out.gate, id(model, othniel), 'discard', 0)).toBe(false);
    expect(canDropOn(out.gate, id(model, othniel), 'territory', 1)).toBe(false);
    expect(canPickUp(out.gate, id(model, asahel))).toBe(false);
    expect(isControlLive(out.gate, 'end-turn')).toBe(false);
  });

  it('moves on when the table matches the expectation', async () => {
    const { model, out } = await playTo('place');
    await model.moveCard(id(model, othniel), 'territory', '0.3', '0.4', 0);
    const after = await settle(model, out.progress);
    expect(after.stepId).toBe('attack');
    expect(after.progress.stepIndex).toBe(out.progress.stepIndex + 1);
    expect(after.progress.missCount).toBe(0);
  });

  it('switches a control on, and off again once the step is over', async () => {
    const { model, out } = await playTo('end');
    expect(out.gate).toEqual({ moves: [], controls: ['end-turn'] });
    expect(out.highlight).toEqual({ kind: 'control', control: 'end-turn' });
    await model.endTurn();
    const after = runLesson(mini, out.progress, model.snapshot());
    expect(after.stepId).toBe('opponent');
    expect(after.gate).toEqual({ moves: [], controls: [] });
  });

  it('cycles the "not that one" lines when the learner tries something else', async () => {
    const { model, out } = await playTo('place');
    const lines = [1, 2, 3].map((misses) => {
      let progress = out.progress;
      for (let i = 0; i < misses; i++) progress = noteMiss(progress);
      return runLesson(mini, progress, model.snapshot()).tutor;
    });
    expect(lines.map((l) => l!.text)).toEqual(['Not that one.', 'Othniel.', 'Not that one.']);
    expect(lines[0]).toMatchObject({ mood: 'question', pointing: true, showNext: false });
  });
});

describe('lesson runner: putting off-script changes right', () => {
  it('puts a stray draw back on top of the deck', async () => {
    const { model, out } = await playTo('place');
    const before = deckOf(model, 0);
    model.draw(0, 1);

    const repair = runLesson(mini, out.progress, model.snapshot());
    expect(repair.next).toEqual({
      kind: 'repair',
      repairs: [{ type: 'toTopOfDeck', cardId: id(model, { seat: 0, name: 'Samuel' }) }],
      silent: false,
    });
    expect(repair.gate).toEqual({ moves: [], controls: [] });
    expect(repair.tutor!.text).toBe('Not that one.');
    expect(repair.progress.missCount).toBe(1);

    const after = await settle(model, out.progress);
    expect(deckOf(model, 0)).toEqual(before);
    expect(after.stepId).toBe('place');
    expect(after.gate.moves).toHaveLength(1);
  });

  it('restores the order when several cards left the deck', async () => {
    const { model, out } = await playTo('place');
    const before = deckOf(model, 0);
    model.draw(0, 3);
    const repair = runLesson(mini, out.progress, model.snapshot());
    // Deepest first, so the original top card ends on top.
    expect(repair.next).toMatchObject({
      repairs: ['Samson', 'Gideon', 'Samuel'].map((name) => ({ type: 'toTopOfDeck', cardId: id(model, { seat: 0, name }) })),
    });
    await settle(model, out.progress);
    expect(deckOf(model, 0)).toEqual(before);
    expect(deckOf(model, 0)).toEqual(expectedDeck(mini, out.progress.stepIndex, 0));
  });

  it('moves a card back from a zone the step did not allow', async () => {
    const { model, out } = await playTo('place');
    await model.moveCard(id(model, othniel), 'discard', '', '', 0);
    const repair = runLesson(mini, out.progress, model.snapshot());
    expect(repair.next).toEqual({
      kind: 'repair',
      repairs: [{ type: 'returnCard', cardId: id(model, othniel), toZone: 'hand', toSeat: 0, at: null }],
      silent: false,
    });
    const after = await settle(model, out.progress);
    expect(zoneOf(model, othniel)).toBe('hand');
    expect(after.tutor!.text).toBe('Not that one.');
    expect(after.gate.moves).toHaveLength(1);
  });

  it('gives an opponent card back to the opponent', async () => {
    const { model, out } = await playTo('place');
    await model.moveCard(id(model, asahel), 'territory', '0.2', '0.2', 0);
    expect(findCard(model.snapshot(), asahel)).toMatchObject({ zone: 'territory', ownerSeat: 0 });
    await settle(model, out.progress);
    expect(findCard(model.snapshot(), asahel)).toMatchObject({ zone: 'hand', ownerSeat: 1 });
  });

  it('also watches while Tim is talking', async () => {
    const model = createTableModel(mini);
    const out = await settle(model, startProgress());
    await model.moveCard(id(model, othniel), 'territory', '0.3', '0.4', 0);
    expect(runLesson(mini, out.progress, model.snapshot()).next).toMatchObject({ kind: 'repair', silent: true });
    const after = await settle(model, out.progress);
    expect(zoneOf(model, othniel)).toBe('hand');
    expect(after.stepId).toBe('hello');
    expect(after.tutor!.text).toBe('Hello.');
  });

  it('slides a card dropped on the wrong half of the battle zone onto its own half, without comment', async () => {
    const { model, out } = await playTo('attack');
    expect(model.snapshot()).toMatchObject({ phase: 'battle', battleState: 'active' });
    await model.moveCard(id(model, othniel), 'battle', '0.1', '0.05', null);

    const repair = runLesson(mini, out.progress, model.snapshot());
    expect(repair.stepId).toBe('attack');
    expect(repair.next).toMatchObject({ kind: 'repair', silent: true });
    expect(repair.progress.missCount).toBe(0);
    expect(repair.tutor!.text).toBe('Put Othniel into battle.');

    const after = await settle(model, out.progress);
    expect(after.stepId).toBe('end');
  });

  it('does not mistake a snapshot that has not caught up for a stray card', async () => {
    const { model, out } = await playTo('after');
    // The table as it was just before the opponent ended its turn: the
    // learner's three new cards are still in the deck.
    const stale = model.snapshot();
    for (const name of ['Samuel', 'Gideon', 'Samson']) {
      const c = stale.cards.find((x) => x.homeSeat === 0 && x.name === name)!;
      c.zone = 'deck';
    }
    const behind = runLesson(mini, { ...out.progress, baseline: null }, stale);
    expect(behind.next).toEqual({ kind: 'wait' });

    // When the snapshot catches up, the drawn cards are not sent back.
    const caughtUp = runLesson(mini, behind.progress, model.snapshot());
    expect(caughtUp.next).toEqual({ kind: 'wait' });
  });
});

describe('lesson runner: opponent', () => {
  it('hands out one action at a time and waits to see each on the table', async () => {
    const { model, out: atEnd } = await playTo('end');
    await model.endTurn();

    // The step's phase first.
    let out = runLesson(mini, atEnd.progress, model.snapshot());
    expect(out.status).toBe('opponent');
    expect(out.tutor).toEqual({ text: 'Their turn.', mood: 'surprised', pointing: false, showNext: false });
    expect(out.next).toEqual({ kind: 'setPhase', action: { type: 'setPhase', phase: 'preparation' } });
    await model.setPhase('preparation');

    out = runLesson(mini, out.progress, model.snapshot());
    expect(out.next).toEqual({
      kind: 'opponent',
      action: { type: 'playToTerritory', cardId: id(model, asahel), seat: 1, at: undefined },
    });
    expect(out.gate).toEqual({ moves: [], controls: [] });

    // Asked again before the move shows on the table: wait, do not send it twice.
    expect(runLesson(mini, out.progress, model.snapshot()).next).toEqual({ kind: 'wait' });

    await runOpponentAction({ type: 'playToTerritory', cardId: id(model, asahel), seat: 1 }, model);
    expect(findCard(model.snapshot(), asahel)).toMatchObject({ zone: 'territory', ownerSeat: 1 });
    out = runLesson(mini, out.progress, model.snapshot());
    expect(out.next).toEqual({ kind: 'opponent', action: { type: 'endTurn' } });

    await model.endTurn();
    out = runLesson(mini, out.progress, model.snapshot());
    expect(out.stepId).toBe('after');
    expect(out.status).toBe('say');
  });

  it('stops the lesson when a scripted call is rejected', async () => {
    const { model, out: atEnd } = await playTo('end');
    await model.endTurn();
    const refusing: LessonReducers = { ...model, moveCard: () => Promise.reject(new Error('Not your card')) };

    const out = await settle(model, atEnd.progress, refusing);
    expect(out.status).toBe('stopped');
    expect(out.tutor).toEqual({ text: 'Stopped.', mood: 'sad', pointing: false, showNext: false });
    expect(out.failure).toEqual({ action: 'playToTerritory', reducer: 'moveCard', message: 'Not your card' });
    expect(out.gate).toEqual({ moves: [], controls: [] });
    expect(out.next).toEqual({ kind: 'wait' });
    // Stopped stays stopped.
    expect(runLesson(mini, nextBubble(mini, out.progress), model.snapshot()).status).toBe('stopped');
  });
});

describe('lesson runner: complete', () => {
  it('plays the short lesson through', async () => {
    const model = createTableModel(mini);
    const { out, trace } = await playLesson(mini, model);
    expect(out.status).toBe('complete');
    expect(out.tutor).toEqual({ text: 'Done.', mood: 'excited', pointing: false, showNext: false });
    expect([...new Set(trace.map((t) => t.stepId))]).toEqual(mini.steps.map((s) => s.id));
    expect(trace.some((t) => t.next.kind === 'repair')).toBe(false);
  });
});
