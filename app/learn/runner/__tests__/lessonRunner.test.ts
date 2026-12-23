import { describe, expect, it } from 'vitest';
import {
  ASAHEL, COME_AND_FIGHT, GIDEON, GOLIATH, HUSHAI, JEPHTHAH, JOAB, LOST_SOUL_WIDOW, SAMSON, STRENGTH, TALL_EGYPTIAN,
} from '../../lessons/firstBattle/cards';
import type { Lesson, TableSnapshot } from '../../lessons/types';
import {
  canDropOn,
  canPickUp,
  expectedDeck,
  failLesson,
  findCard,
  finishOpponentStep,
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

const hero = { seat: 0, name: SAMSON.name } as const;
const asahel = { seat: 1, name: ASAHEL.name } as const;

// A short lesson with one of everything.
const mini: Lesson = {
  id: 'mini',
  learnerSeat: 0,
  firstSeat: 0,
  seats: [
    // Opening hand: Samson. Next turn's draw: Tall Egyptian, Gideon, Jephthah.
    { displayName: 'You', deck: [SAMSON, TALL_EGYPTIAN, GIDEON, JEPHTHAH, STRENGTH], handSize: 1 },
    // Opening hand: Asahel (the soul goes to the Land of Bondage). Next draw: Joab, Hushai, Goliath.
    { displayName: 'Opponent', deck: [LOST_SOUL_WIDOW, ASAHEL, JOAB, HUSHAI, GOLIATH, COME_AND_FIGHT], handSize: 1 },
  ],
  stopped: { text: 'Stopped.', mood: 'sad' },
  steps: [
    {
      id: 'hello',
      kind: 'say',
      bubbles: [
        { text: 'Hello.', mood: 'happy' },
        { text: 'This is Samson.', mood: 'happy', pointAt: { kind: 'card', card: hero } },
      ],
    },
    {
      id: 'place',
      kind: 'do',
      phase: 'preparation',
      bubble: { text: 'Put Samson in your territory.', mood: 'question', pointAt: { kind: 'card', card: hero } },
      allow: { moves: [{ card: hero, from: { zone: 'hand', seat: 0 }, to: { zone: 'territory', seat: 0 } }] },
      expect: [{ type: 'cardInZone', card: hero, zone: 'territory', seat: 0 }],
      notThatOne: ['Not that one.', 'Samson.'],
    },
    {
      id: 'attack',
      kind: 'do',
      phase: 'battle',
      bubble: { text: 'Put Samson into battle.', mood: 'question' },
      allow: { moves: [{ card: hero, from: { zone: 'territory', seat: 0 }, to: { zone: 'battle', seat: 0 } }] },
      expect: [{ type: 'cardInBattle', card: hero, side: 0 }],
      notThatOne: ['Not that one.', 'Samson.'],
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
    { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [], note: '' },
  ],
};

const id = (model: TableModel, ref: { seat: 0 | 1; name: string }) => findCard(model.snapshot(), ref)!.id;
const zoneOf = (model: TableModel, ref: { seat: 0 | 1; name: string }) => findCard(model.snapshot(), ref)!.zone;
const deckOf = (model: TableModel, seat: 0 | 1) =>
  model.cards().filter((c) => c.zone === 'deck' && c.ownerSeat === seat).sort((a, b) => a.zoneIndex - b.zoneIndex).map((c) => c.def.name);

/**
 * Evaluates, carrying out phase changes, opponent actions and repairs, and
 * moving on from a finished opponent step, until the runner waits.
 */
async function settle(model: TableModel, progress: LessonProgress, reducers: LessonReducers = model): Promise<RunnerOutput> {
  for (let i = 0; i < 50; i++) {
    const out = runLesson(mini, progress, model.snapshot());
    progress = out.progress;
    if (out.next.kind === 'wait') return out;
    if (out.next.kind === 'linger') {
      progress = finishOpponentStep(mini, progress);
      continue;
    }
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
    const empty: TableSnapshot = { cards: [], turnSeat: 0, phase: 'draw', battleState: '', battleCardRelW: 0, battleCardRelH: 0 };
    const out = runLesson(mini, startProgress(), empty);
    expect(out.status).toBe('loading');
    expect(out.tutor).toBeNull();
    expect(out.gate).toEqual({ moves: [], controls: [], menus: [], notes: [] });
    expect(out.next).toEqual({ kind: 'wait' });
  });
});

describe('lesson runner: say', () => {
  it('shows one bubble at a time and moves on after Next on the last', async () => {
    const model = createTableModel(mini);
    let out = await settle(model, startProgress());
    expect(out.status).toBe('say');
    expect(out.tutor).toEqual({ text: 'Hello.', mood: 'happy', pointing: false, showNext: true, preview: null, hint: null });
    expect(out.highlight).toBeNull();
    expect(out.gate).toEqual({ moves: [], controls: [], menus: [], notes: [] });

    out = await settle(model, nextBubble(mini, out.progress));
    expect(out.tutor).toEqual({ text: 'This is Samson.', mood: 'happy', pointing: true, showNext: true, preview: hero, hint: null });
    expect(out.highlight).toEqual({ kind: 'card', cardId: id(model, hero), card: hero });

    out = await settle(model, nextBubble(mini, out.progress));
    expect(out.stepId).toBe('place');
    expect(out.status).toBe('do');
  });

  it('ignores Next outside a say step', async () => {
    const { out } = await playTo('place');
    expect(nextBubble(mini, out.progress)).toBe(out.progress);
  });
});

describe('lesson runner: the card preview and the battle totals', () => {
  // The attack step points at the battle totals and names Samson for the preview.
  const totals: Lesson = {
    ...mini,
    steps: mini.steps.map((s) =>
      s.id === 'attack' && s.kind === 'do'
        ? { ...s, bubble: { ...s.bubble, pointAt: { kind: 'battleTotals' }, preview: hero } }
        : s),
  };

  it('shows the card a line names even when it points elsewhere, and keeps it through "not that one"', async () => {
    const model = createTableModel(totals);
    let reached: RunnerOutput | null = null;
    await playLesson(totals, model, {
      onOutput: (out) => {
        if (!reached && out.stepId === 'attack' && out.next.kind === 'wait') {
          reached = out;
          throw new Stop();
        }
      },
    }).catch((e) => {
      if (!(e instanceof Stop)) throw e;
    });
    const out = reached as RunnerOutput | null;
    expect(out?.tutor).toEqual({ text: 'Put Samson into battle.', mood: 'question', pointing: true, showNext: false, preview: hero, hint: null });
    expect(out?.highlight).toEqual({ kind: 'battleTotals' });

    const missed = runLesson(totals, noteMiss(out!.progress), model.snapshot());
    expect(missed.tutor).toMatchObject({ text: 'Not that one.', preview: hero });
    expect(missed.highlight).toEqual({ kind: 'battleTotals' });
  });
});

describe('lesson runner: do', () => {
  it('sets the step\'s phase before asking the learner for anything', async () => {
    const model = createTableModel(mini);
    const atPlace = nextBubble(mini, nextBubble(mini, (await settle(model, startProgress())).progress));
    const out = runLesson(mini, atPlace, model.snapshot());
    expect(out.next).toEqual({ kind: 'setPhase', action: { type: 'setPhase', phase: 'preparation' } });
    expect(out.gate).toEqual({ moves: [], controls: [], menus: [], notes: [] });
  });

  it('allows only what the step names', async () => {
    const { model, out } = await playTo('place');
    expect(model.snapshot().phase).toBe('preparation');
    expect(out.tutor).toEqual({ text: 'Put Samson in your territory.', mood: 'question', pointing: true, showNext: false, preview: hero, hint: null });
    expect(out.gate).toEqual({
      moves: [{ cardId: id(model, hero), cardName: 'Samson', to: [{ zone: 'territory', seat: 0 }] }],
      controls: [],
      menus: [],
      notes: [],
    });
    expect(canPickUp(out.gate, id(model, hero))).toBe(true);
    expect(canDropOn(out.gate, id(model, hero), 'territory', 0)).toBe(true);
    expect(canDropOn(out.gate, id(model, hero), 'discard', 0)).toBe(false);
    expect(canDropOn(out.gate, id(model, hero), 'territory', 1)).toBe(false);
    expect(canPickUp(out.gate, id(model, asahel))).toBe(false);
    expect(isControlLive(out.gate, 'end-turn')).toBe(false);
  });

  it('moves on when the table matches the expectation', async () => {
    const { model, out } = await playTo('place');
    await model.moveCard(id(model, hero), 'territory', '0.3', '0.4', 0);
    const after = await settle(model, out.progress);
    expect(after.stepId).toBe('attack');
    expect(after.progress.stepIndex).toBe(out.progress.stepIndex + 1);
    expect(after.progress.missCount).toBe(0);
  });

  it('switches a control on, and off again once the step is over', async () => {
    const { model, out } = await playTo('end');
    expect(out.gate).toEqual({ moves: [], controls: ['end-turn'], menus: [], notes: [] });
    expect(out.highlight).toEqual({ kind: 'control', control: 'end-turn' });
    await model.endTurn();
    const after = runLesson(mini, out.progress, model.snapshot());
    expect(after.stepId).toBe('opponent');
    expect(after.gate).toEqual({ moves: [], controls: [], menus: [], notes: [] });
  });

  it('cycles the "not that one" lines when the learner tries something else', async () => {
    const { model, out } = await playTo('place');
    const lines = [1, 2, 3].map((misses) => {
      let progress = out.progress;
      for (let i = 0; i < misses; i++) progress = noteMiss(progress);
      return runLesson(mini, progress, model.snapshot()).tutor;
    });
    expect(lines.map((l) => l!.text)).toEqual(['Not that one.', 'Samson.', 'Not that one.']);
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
      repairs: [{ type: 'toTopOfDeck', cardId: id(model, { seat: 0, name: 'Tall Egyptian' }) }],
      silent: false,
    });
    expect(repair.gate).toEqual({ moves: [], controls: [], menus: [], notes: [] });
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
      repairs: ['Jephthah, the Rash', 'Gideon', 'Tall Egyptian'].map((name) => ({ type: 'toTopOfDeck', cardId: id(model, { seat: 0, name }) })),
    });
    await settle(model, out.progress);
    expect(deckOf(model, 0)).toEqual(before);
    expect(deckOf(model, 0)).toEqual(expectedDeck(mini, out.progress.stepIndex, 0));
  });

  it('moves a card back from a zone the step did not allow', async () => {
    const { model, out } = await playTo('place');
    await model.moveCard(id(model, hero), 'discard', '', '', 0);
    const repair = runLesson(mini, out.progress, model.snapshot());
    expect(repair.next).toEqual({
      kind: 'repair',
      repairs: [{ type: 'returnCard', cardId: id(model, hero), toZone: 'hand', toSeat: 0, at: null }],
      silent: false,
    });
    const after = await settle(model, out.progress);
    expect(zoneOf(model, hero)).toBe('hand');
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
    await model.moveCard(id(model, hero), 'territory', '0.3', '0.4', 0);
    expect(runLesson(mini, out.progress, model.snapshot()).next).toMatchObject({ kind: 'repair', silent: true });
    const after = await settle(model, out.progress);
    expect(zoneOf(model, hero)).toBe('hand');
    expect(after.stepId).toBe('hello');
    expect(after.tutor!.text).toBe('Hello.');
  });

  it('slides a card dropped on the wrong half of the battle zone onto its own half, without comment', async () => {
    const { model, out } = await playTo('attack');
    expect(model.snapshot()).toMatchObject({ phase: 'battle', battleState: 'active' });
    await model.moveCard(id(model, hero), 'battle', '0.1', '0.05', null);

    const repair = runLesson(mini, out.progress, model.snapshot());
    expect(repair.stepId).toBe('attack');
    expect(repair.next).toMatchObject({ kind: 'repair', silent: true });
    expect(repair.progress.missCount).toBe(0);
    expect(repair.tutor!.text).toBe('Put Samson into battle.');

    const after = await settle(model, out.progress);
    expect(after.stepId).toBe('end');
  });

  it('does not mistake a snapshot that has not caught up for a stray card', async () => {
    const { model, out } = await playTo('after');
    // The table as it was just before the opponent ended its turn: the
    // learner's three new cards are still in the deck.
    const stale = model.snapshot();
    for (const name of ['Tall Egyptian', 'Gideon', 'Jephthah, the Rash']) {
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
  const theirLine = { text: 'Their turn.', mood: 'surprised', pointing: false, showNext: false, preview: null, hint: null };

  it('thinks, then acts and speaks, then thinks before each later action, then leaves the line up', async () => {
    const { model, out: atEnd } = await playTo('end');
    await model.endTurn();

    // The step's phase first. The opponent is thinking from the start, and
    // Tim says nothing about a move that is not on the table yet.
    let out = runLesson(mini, atEnd.progress, model.snapshot());
    expect(out.status).toBe('opponent');
    expect(out.thinking).toBe(true);
    expect(out.tutor).toBeNull();
    expect(out.next).toEqual({ kind: 'setPhase', action: { type: 'setPhase', phase: 'preparation' } });
    await model.setPhase('preparation');

    // The first action, after the longer pause. Still no line.
    out = runLesson(mini, out.progress, model.snapshot());
    expect(out.next).toEqual({
      kind: 'opponent',
      action: { type: 'playToTerritory', cardId: id(model, asahel), seat: 1, at: undefined },
      first: true,
    });
    expect(out.thinking).toBe(true);
    expect(out.tutor).toBeNull();
    expect(out.gate).toEqual({ moves: [], controls: [], menus: [], notes: [] });

    // Asked again before the move shows on the table: wait, do not send it twice.
    const waiting = runLesson(mini, out.progress, model.snapshot());
    expect(waiting.next).toEqual({ kind: 'wait' });
    expect(waiting.thinking).toBe(true);
    expect(waiting.tutor).toBeNull();

    // The first action lands: the line appears with it, and the opponent is
    // already thinking about the next one, which follows the shorter pause.
    await runOpponentAction({ type: 'playToTerritory', cardId: id(model, asahel), seat: 1 }, model);
    expect(findCard(model.snapshot(), asahel)).toMatchObject({ zone: 'territory', ownerSeat: 1 });
    out = runLesson(mini, out.progress, model.snapshot());
    expect(out.tutor).toEqual(theirLine);
    expect(out.thinking).toBe(true);
    expect(out.next).toEqual({ kind: 'opponent', action: { type: 'endTurn' }, first: false });

    // The last action lands: no more thinking. The step does not move on by
    // itself; its line stays up until the caller has given it its reading time.
    await model.endTurn();
    out = runLesson(mini, out.progress, model.snapshot());
    expect(out.stepId).toBe('opponent');
    expect(out.status).toBe('opponent');
    expect(out.tutor).toEqual(theirLine);
    expect(out.thinking).toBe(false);
    expect(out.next).toEqual({ kind: 'linger' });
    expect(runLesson(mini, out.progress, model.snapshot()).next).toEqual({ kind: 'linger' });

    out = runLesson(mini, finishOpponentStep(mini, out.progress), model.snapshot());
    expect(out.stepId).toBe('after');
    expect(out.status).toBe('say');
    expect(out.thinking).toBe(false);
  });

  it('does not move on from an opponent step that still has an action to land', async () => {
    const { model, out: atEnd } = await playTo('end');
    await model.endTurn();
    const out = runLesson(mini, atEnd.progress, model.snapshot());
    expect(out.status).toBe('opponent');
    expect(finishOpponentStep(mini, out.progress)).toBe(out.progress);
  });

  it('leaves every other kind of step alone when asked to finish an opponent step', async () => {
    const { out } = await playTo('place');
    expect(finishOpponentStep(mini, out.progress)).toBe(out.progress);
  });

  it('just thinks and acts when the step has no line', async () => {
    const silent: Lesson = {
      ...mini,
      steps: mini.steps.map((s) => (s.kind === 'opponent' ? { ...s, bubble: undefined } : s)),
    };
    const model = createTableModel(silent);
    const seen: RunnerOutput[] = [];
    await playLesson(silent, model, { onOutput: (o) => { if (o.stepId === 'opponent') seen.push(o); } });
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((o) => o.tutor === null)).toBe(true);
    expect(seen.filter((o) => o.next.kind === 'opponent').map((o) => o.thinking)).toEqual([true, true]);
    expect(seen[seen.length - 1]).toMatchObject({ next: { kind: 'linger' }, thinking: false });
  });

  it('is only "thinking" while it is the opponent the lesson is waiting on', async () => {
    const model = createTableModel(mini);
    const thinkingAt = new Map<string, boolean[]>();
    await playLesson(mini, model, {
      onOutput: (o) => thinkingAt.set(o.status, [...(thinkingAt.get(o.status) ?? []), o.thinking]),
    });
    for (const status of ['say', 'do', 'complete']) expect(thinkingAt.get(status)!.some(Boolean), status).toBe(false);
    expect(thinkingAt.get('opponent')!.some(Boolean)).toBe(true);
  });

  it('stops the lesson when a scripted call is rejected', async () => {
    const { model, out: atEnd } = await playTo('end');
    await model.endTurn();
    const refusing: LessonReducers = { ...model, moveCard: () => Promise.reject(new Error('Not your card')) };

    const out = await settle(model, atEnd.progress, refusing);
    expect(out.status).toBe('stopped');
    expect(out.thinking).toBe(false);
    expect(out.tutor).toEqual({ text: 'Stopped.', mood: 'sad', pointing: false, showNext: false, preview: null, hint: null });
    expect(out.failure).toEqual({ action: 'playToTerritory', reducer: 'moveCard', message: 'Not your card' });
    expect(out.gate).toEqual({ moves: [], controls: [], menus: [], notes: [] });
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
    expect(out.tutor).toEqual({ text: 'Done.', mood: 'happy', pointing: false, showNext: false, preview: null, hint: null });
    expect([...new Set(trace.map((t) => t.stepId))]).toEqual(mini.steps.map((s) => s.id));
    expect(trace.some((t) => t.next.kind === 'repair')).toBe(false);
  });
});
