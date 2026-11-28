// An opponent step that stops for the learner (`waitForNext`), instead of
// moving on by itself after a reading pause.
//   'after':  the actions run as usual, then the line shows Next and waits.
//   'before': the line and Next come first with nothing done; Next runs the
//             actions, and the lesson moves straight on when they have landed.

import { describe, expect, it } from 'vitest';
import {
  ASAHEL, COME_AND_FIGHT, GIDEON, GOLIATH, HUSHAI, JEPHTHAH, JOAB, LOST_SOUL_WIDOW, SAMSON, STRENGTH, TALL_EGYPTIAN,
} from '../../lessons/firstBattle/cards';
import type { Lesson, OpponentStep } from '../../lessons/types';
import {
  findCard,
  finishOpponentStep,
  nextBubble,
  runLesson,
  startProgress,
  type LessonProgress,
  type RunnerOutput,
} from '../lessonRunner';
import { parseSavedPosition, resumeProgress, toSavedPosition } from '../lessonResume';
import { runOpponentAction } from '../opponentDriver';
import { createTableModel, type TableModel } from '../tableModel';
import { playLesson } from './playLesson';

const asahel = { seat: 1, name: ASAHEL.name } as const;

/** The learner ends the turn; the opponent plays a Hero and ends its own. */
function course(waitForNext: OpponentStep['waitForNext'], withLine = true): Lesson {
  const bubble: OpponentStep['bubble'] = withLine ? { text: 'Their turn.', mood: 'surprised' } : undefined;
  return {
    id: 'stops',
    learnerSeat: 0,
    firstSeat: 0,
    seats: [
      { displayName: 'You', deck: [SAMSON, TALL_EGYPTIAN, GIDEON, JEPHTHAH, STRENGTH], handSize: 1 },
      { displayName: 'Opponent', deck: [LOST_SOUL_WIDOW, ASAHEL, JOAB, HUSHAI, GOLIATH, COME_AND_FIGHT], handSize: 1 },
    ],
    stopped: { text: 'Stopped.', mood: 'sad' },
    steps: [
      {
        id: 'end',
        kind: 'do',
        bubble: { text: 'End your turn.', mood: 'question' },
        allow: { controls: ['end-turn'] },
        expect: [{ type: 'turn', seat: 1 }],
        notThatOne: ['End your turn.'],
      },
      {
        id: 'opponent',
        kind: 'opponent',
        phase: 'preparation',
        waitForNext,
        bubble,
        actions: [{ type: 'playToTerritory', card: asahel }, { type: 'endTurn' }],
      },
      { id: 'after', kind: 'say', bubbles: [{ text: 'Your turn again.', mood: 'happy' }] },
      { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [], note: '' },
    ],
  };
}

const theirLine = (showNext: boolean) => ({ text: 'Their turn.', mood: 'surprised', pointing: false, showNext, preview: null, hint: null });
const cardId = (model: TableModel, ref: { seat: 0 | 1; name: string }) => findCard(model.snapshot(), ref)!.id;
const zoneOf = (model: TableModel, ref: { seat: 0 | 1; name: string }) => findCard(model.snapshot(), ref)!.zone;

/** The table and the runner's first answer on the opponent step. */
async function atOpponentStep(lesson: Lesson): Promise<{ model: TableModel; out: RunnerOutput }> {
  const model = createTableModel(lesson);
  const atEnd = runLesson(lesson, startProgress(), model.snapshot());
  expect(atEnd.stepId).toBe('end');
  await model.endTurn();
  const out = runLesson(lesson, atEnd.progress, model.snapshot());
  expect(out).toMatchObject({ stepId: 'opponent', status: 'opponent' });
  return { model, out };
}

/** Carries out the one call the runner asked for, and asks it again. */
async function carryOut(lesson: Lesson, model: TableModel, out: RunnerOutput): Promise<RunnerOutput> {
  if (out.next.kind !== 'opponent' && out.next.kind !== 'setPhase') throw new Error(`nothing to carry out: ${out.next.kind}`);
  expect(await runOpponentAction(out.next.action, model)).toEqual({ status: 'done' });
  return runLesson(lesson, out.progress, model.snapshot());
}

const game = { code: 'ABC234', gameId: '77' };
/** A reload: what is saved goes to a string and comes back, and the runner starts from it. */
function reload(lesson: Lesson, progress: LessonProgress): LessonProgress {
  const resumed = resumeProgress(lesson, game, parseSavedPosition(JSON.stringify(toSavedPosition(lesson, game, progress, 1000))));
  if (!resumed) throw new Error('the saved position was not accepted');
  return resumed;
}

describe('an opponent step that waits for Next after its actions', () => {
  const lesson = course('after');

  it('plays as usual, then shows Next on its line and waits', async () => {
    const { model, out: first } = await atOpponentStep(lesson);
    // Thinking, the phase, the long pause before the first move: all as usual.
    expect(first).toMatchObject({ thinking: true, tutor: null, next: { kind: 'setPhase' } });
    let out = await carryOut(lesson, model, first);
    expect(out).toMatchObject({ thinking: true, tutor: null, next: { kind: 'opponent', action: { type: 'playToTerritory' }, first: true } });

    // The line comes with the first move, with no Next while a move is still to come.
    out = await carryOut(lesson, model, out);
    expect(out.tutor).toEqual(theirLine(false));
    expect(out).toMatchObject({ thinking: true, next: { kind: 'opponent', action: { type: 'endTurn' }, first: false } });
    // A Next from somewhere (a key held down) does nothing yet.
    expect(nextBubble(lesson, out.progress)).toBe(out.progress);

    // The last move has landed: Next, and no reading pause to wait out.
    out = await carryOut(lesson, model, out);
    expect(out).toMatchObject({ stepId: 'opponent', status: 'opponent', thinking: false, next: { kind: 'wait' } });
    expect(out.tutor).toEqual(theirLine(true));
    expect(out.gate).toEqual({ moves: [], controls: [], menus: [], notes: [] });
    // It stays there however often it is asked.
    expect(runLesson(lesson, out.progress, model.snapshot())).toEqual(out);

    const after = runLesson(lesson, nextBubble(lesson, out.progress), model.snapshot());
    expect(after).toMatchObject({ stepId: 'after', status: 'say' });
  });

  it('comes back from a reload still waiting, and sends nothing again', async () => {
    const { model, out: first } = await atOpponentStep(lesson);
    let out = await carryOut(lesson, model, first);
    out = await carryOut(lesson, model, out);
    out = await carryOut(lesson, model, out);
    expect(out.tutor).toEqual(theirLine(true));

    const again = runLesson(lesson, reload(lesson, out.progress), model.snapshot());
    expect(again).toMatchObject({ stepId: 'opponent', thinking: false, next: { kind: 'wait' } });
    expect(again.tutor).toEqual(theirLine(true));
    expect(runLesson(lesson, nextBubble(lesson, again.progress), model.snapshot()).stepId).toBe('after');
  });

  it('with no line there is nothing to put Next on, so the step moves on by itself', async () => {
    const silent = course('after', false);
    const model = createTableModel(silent);
    const { out, trace } = await playLesson(silent, model);
    expect(out.status).toBe('complete');
    expect(trace.filter((t) => t.stepId === 'opponent').some((t) => t.next.kind === 'linger')).toBe(true);
  });
});

describe('an opponent step that waits for Next before its actions', () => {
  const lesson = course('before');

  it('shows its line and Next first, with nothing done and nobody thinking', async () => {
    const { model, out } = await atOpponentStep(lesson);
    expect(out).toMatchObject({ thinking: false, next: { kind: 'wait' } });
    expect(out.tutor).toEqual(theirLine(true));
    // Not even the step's phase: the table is as the learner left it.
    expect(model.snapshot()).toMatchObject({ turnSeat: 1, phase: 'draw' });
    expect(zoneOf(model, asahel)).toBe('hand');
    expect(out.progress).toMatchObject({ actionIndex: 0, actionSent: false, nextTapped: false });
    // It does not time out, and it is not a step to "finish".
    expect(runLesson(lesson, out.progress, model.snapshot())).toEqual(out);
    expect(finishOpponentStep(lesson, out.progress)).toBe(out.progress);
  });

  it('runs its actions on Next, without the long pause, and then moves straight on', async () => {
    const { model, out: waiting } = await atOpponentStep(lesson);
    const tapped = nextBubble(lesson, waiting.progress);
    expect(tapped).toMatchObject({ nextTapped: true });

    let out = runLesson(lesson, tapped, model.snapshot());
    // The line stays up, without its Next, while the moves are made.
    expect(out.tutor).toEqual(theirLine(false));
    expect(out).toMatchObject({ thinking: false, next: { kind: 'setPhase', action: { type: 'setPhase', phase: 'preparation' } } });
    out = await carryOut(lesson, model, out);
    expect(out.next).toEqual({
      kind: 'opponent',
      action: { type: 'playToTerritory', cardId: cardId(model, asahel), seat: 1, at: undefined },
      first: false,
    });
    expect(out.thinking).toBe(false);
    // A second Next while the moves are landing changes nothing.
    expect(nextBubble(lesson, out.progress)).toBe(out.progress);

    out = await carryOut(lesson, model, out);
    expect(out.tutor).toEqual(theirLine(false));
    expect(out).toMatchObject({ stepId: 'opponent', thinking: false, next: { kind: 'opponent', action: { type: 'endTurn' }, first: false } });

    // The last move lands and the next step is up: no pause, no second Next.
    out = await carryOut(lesson, model, out);
    expect(out).toMatchObject({ stepId: 'after', status: 'say', next: { kind: 'wait' } });
    expect(out.progress.nextTapped).toBe(false);
    expect(model.snapshot().turnSeat).toBe(0);
  });

  it('a reload before Next: the line and Next again, and still nothing done', async () => {
    const { model, out } = await atOpponentStep(lesson);
    const again = runLesson(lesson, reload(lesson, out.progress), model.snapshot());
    expect(again).toMatchObject({ stepId: 'opponent', thinking: false, next: { kind: 'wait' } });
    expect(again.tutor).toEqual(theirLine(true));
    expect(zoneOf(model, asahel)).toBe('hand');
  });

  it('a reload after Next, before the first move reached the server: carries on, with no second Next', async () => {
    const { model, out: waiting } = await atOpponentStep(lesson);
    let out = runLesson(lesson, nextBubble(lesson, waiting.progress), model.snapshot());
    out = await carryOut(lesson, model, out);
    expect(out.next).toMatchObject({ kind: 'opponent', action: { type: 'playToTerritory' } });
    expect(out.progress).toMatchObject({ actionIndex: 0, actionSent: true, nextTapped: true });

    // The call was lost with the page.
    const again = runLesson(lesson, reload(lesson, out.progress), model.snapshot());
    expect(again.tutor).toEqual(theirLine(false));
    expect(again.next).toEqual(out.next);
  });

  it('a reload after the last move landed: the lesson is on the next step, not stranded', async () => {
    const { model, out: waiting } = await atOpponentStep(lesson);
    let out = runLesson(lesson, nextBubble(lesson, waiting.progress), model.snapshot());
    out = await carryOut(lesson, model, out);
    out = await carryOut(lesson, model, out);
    expect(out.next).toMatchObject({ kind: 'opponent', action: { type: 'endTurn' } });
    // The turn ends on the server, and the page reloads before the runner sees it.
    await model.endTurn();
    const again = runLesson(lesson, reload(lesson, out.progress), model.snapshot());
    expect(again).toMatchObject({ stepId: 'after', status: 'say', next: { kind: 'wait' } });
  });

  it('a place saved before the field existed reads back as "not tapped"', () => {
    const saved = toSavedPosition(lesson, game, { ...startProgress(), stepIndex: 1, nextTapped: true }, 1000);
    expect(saved.nextTapped).toBe(true);
    const { nextTapped: _dropped, ...older } = saved;
    expect(parseSavedPosition(JSON.stringify(older))).toMatchObject({ stepIndex: 1, nextTapped: false });
    // And it only ever means something on an opponent step.
    const onSay = toSavedPosition(lesson, game, { ...startProgress(), stepIndex: 2, nextTapped: true }, 1000);
    expect(resumeProgress(lesson, game, onSay)).toMatchObject({ stepIndex: 2, nextTapped: false });
  });

  it('with no line there is no Next to wait for, so the step plays like any other', async () => {
    const silent = course('before', false);
    const model = createTableModel(silent);
    const { out, trace } = await playLesson(silent, model);
    expect(out.status).toBe('complete');
    const steps = trace.filter((t) => t.stepId === 'opponent');
    expect(steps.some((t) => t.thinking)).toBe(true);
    expect(steps.some((t) => t.next.kind === 'linger')).toBe(true);
  });
});

describe('the test learner', () => {
  it.each(['before', 'after'] as const)('taps Next on a step that waits %s its actions, and finishes the lesson', async (when) => {
    const lesson = course(when);
    const model = createTableModel(lesson);
    const { out, trace } = await playLesson(lesson, model);
    expect(out.status).toBe('complete');
    expect([...new Set(trace.map((t) => t.stepId))]).toEqual(lesson.steps.map((s) => s.id));
    expect(trace.some((t) => t.next.kind === 'repair')).toBe(false);
    // Neither kind of stop is a reading pause.
    expect(trace.filter((t) => t.stepId === 'opponent').some((t) => t.next.kind === 'linger')).toBe(false);
  });
});
