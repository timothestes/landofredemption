// A lesson that lets the learner move the phase bar themselves
// (`learnerRunsPhases`): the runner leaves the learner's phase alone, opens
// the phase the step asks for, and answers a wrong phase move with the
// lesson's own refusal line. Played on the in-memory table model.

import { describe, expect, it } from 'vitest';
import { lostSoulsLesson } from '../../lessons/lostSouls/lesson';
import type { DoStep, Lesson, LessonCard, Step } from '../../lessons/types';
import { noteMiss, runLesson, startProgress, type RunnerOutput } from '../lessonRunner';
import { judgeGatedCall, type GateTableView } from '@/app/play/lesson/lessonGate';
import { createTableModel } from '../tableModel';
import { playLesson } from './playLesson';

const filler = (name: string): LessonCard => ({
  key: name.toLowerCase(),
  name,
  type: 'Evil Character',
  brigade: 'Black',
  strength: '1',
  toughness: '1',
  alignment: 'Evil',
  reference: '',
  ability: '',
  identifier: '',
  cardSet: 'Lesson',
  cardImgFile: '',
});

const refusals = {
  back: 'No going back.',
  skip: 'One phase at a time. Next is {next}.',
  notNow: 'Not now.',
};

const toPhase = (id: string, phase: 'upkeep' | 'preparation'): Step => ({
  id,
  kind: 'do',
  phase: 'battle',
  bubble: { text: `Move to ${phase}.`, mood: 'question' },
  allow: {},
  expect: [{ type: 'phase', phase }],
  notThatOne: ['Not that one.'],
});

const toy = (over: Partial<Lesson> = {}): Lesson => ({
  id: 'learner-phases',
  learnerSeat: 0,
  firstSeat: 0,
  seats: [
    { displayName: 'You', deck: ['Ann', 'Bea', 'Cal', 'Dee'].map(filler), handSize: 2 },
    { displayName: 'Opponent', deck: ['Eve', 'Fay', 'Gus', 'Hal'].map(filler), handSize: 2 },
  ],
  stopped: { text: 'Stopped.', mood: 'sad' },
  learnerRunsPhases: true,
  phaseRefusals: refusals,
  steps: [
    toPhase('to-upkeep', 'upkeep'),
    toPhase('to-preparation', 'preparation'),
    { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] },
  ],
  ...over,
});

const first = (l: Lesson): RunnerOutput => runLesson(l, startProgress(), createTableModel(l).snapshot());

describe('a lesson where the learner runs their phases', () => {
  it("runner does not set the learner's phase", () => {
    const out = first(toy());
    expect(out.stepId).toBe('to-upkeep');
    expect(out.next.kind).not.toBe('setPhase');
    expect(out.status).toBe('do');
  });

  // Tim, 12/03: "allow jumping straight to battle please. Don't need to do
  // One phase at a time". The bar opens the phase the step expects and every
  // phase after it up to Battle; Discard still waits for the battle.
  it('opens the phase the step expects and every one after it, up to Battle', () => {
    const out = first(toy());
    expect(out.gate.phases).toEqual(['upkeep', 'preparation', 'battle']);
  });

  it('a jump past the phase a step expects meets it, and the steps for the phases jumped over', async () => {
    const l = toy();
    const model = createTableModel(l);
    const out = first(l);
    expect(out.stepId).toBe('to-upkeep');
    await model.setPhase('battle');
    const after = runLesson(l, out.progress, model.snapshot());
    // to-upkeep is met by Battle, and so is to-preparation: the lesson ends.
    const end = runLesson(l, after.progress, model.snapshot());
    expect([after.stepId, end.stepId]).toContain('done');
  });

  it("runner still sets the opponent's phase", () => {
    const l = toy({
      firstSeat: 1,
      steps: [
        {
          id: 'opp-upkeep',
          kind: 'opponent',
          phase: 'upkeep',
          actions: [{ type: 'endTurn' }],
        },
        { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] },
      ],
    });
    const out = first(l);
    expect(out.next).toEqual({ kind: 'setPhase', action: { type: 'setPhase', phase: 'upkeep' } });
  });

  it('plays through when the learner presses the phase bar one phase at a time', async () => {
    const l = toy();
    const model = createTableModel(l);
    const { out } = await playLesson(l, model);
    expect(out.status).toBe('complete');
    expect(model.snapshot().phase).toBe('preparation');
  });

  it('a skip miss shows phaseRefusals.skip with the next phase named', () => {
    const l = toy();
    const model = createTableModel(l);
    const out = first(l);
    const missed = runLesson(l, noteMiss(out.progress, undefined, 'phase-skip'), model.snapshot());
    expect(missed.tutor?.text).toBe('One phase at a time. Next is Upkeep.');
    expect(runLesson(l, noteMiss(out.progress, undefined, 'phase-back'), model.snapshot()).tutor?.text).toBe('No going back.');
    // "Not now" is the battle still to finish: with no card in battle, the
    // step's own line answers (the Protect lesson's whole-script test has it
    // said with a battle on).
    expect(runLesson(l, noteMiss(out.progress, undefined, 'phase-not-now'), model.snapshot()).tutor?.text).toBe('Not that one.');
  });

  it('a miss with no reason still shows the step\'s own line', () => {
    const l = toy();
    const out = first(l);
    const missed = runLesson(l, noteMiss(out.progress), createTableModel(l).snapshot());
    expect(missed.tutor?.text).toBe('Not that one.');
  });

  it('clears the reason when the step changes', async () => {
    const l = toy();
    const model = createTableModel(l);
    const out = first(l);
    const missed = runLesson(l, noteMiss(out.progress, undefined, 'phase-skip'), model.snapshot());
    expect(missed.progress.missReason).toBe('phase-skip');
    await model.setPhase('upkeep');
    const next = runLesson(l, missed.progress, model.snapshot());
    expect(next.stepId).toBe('to-preparation');
    expect(next.progress.missReason).toBeUndefined();
  });
});

// A step that holds the learner in one phase: `only` opens that phase and no
// later one, and `phaseRefusal` is the step's own line for a refused move.
describe('a phase step that opens one phase, and a step\'s own refusal', () => {
  const only = (phase: 'upkeep' | 'preparation'): Step => ({ ...(toPhase(`only-${phase}`, phase) as DoStep), expect: [{ type: 'phase', phase, only: true }] });
  const held = (over: Partial<Step> = {}): Step =>
    ({
      id: 'held',
      kind: 'do',
      phase: 'battle',
      bubble: { text: 'Do the thing.', mood: 'question' },
      allow: {},
      expect: [{ type: 'cardInZone', card: { seat: 0, name: 'Ann' }, zone: 'territory', seat: 0 }],
      notThatOne: ['Not that one.'],
      ...over,
    }) as Step;

  it('a phase step marked only opens that phase and no later one', () => {
    const l = toy({ steps: [only('upkeep'), { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] }] });
    const out = first(l);
    expect(out.stepId).toBe('only-upkeep');
    expect(out.gate.phases).toEqual(['upkeep']);
  });

  it('it is still met once the table is past it', async () => {
    const l = toy({ steps: [only('upkeep'), { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] }] });
    const model = createTableModel(l);
    await model.setPhase('preparation');
    expect(runLesson(l, startProgress(), model.snapshot()).stepId).toBe('done');
  });

  it("a step's phaseRefusal is said when the phase bar is refused", () => {
    const l = toy({ steps: [held({ phaseRefusal: 'X' }), { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] }] });
    const out = first(l);
    for (const reason of ['phase-back', 'phase-skip'] as const) {
      expect(runLesson(l, noteMiss(out.progress, undefined, reason), createTableModel(l).snapshot()).tutor?.text).toBe('X');
    }
    // "Not now" is the battle: the step's line is not for it.
    expect(runLesson(l, noteMiss(out.progress, undefined, 'phase-not-now'), createTableModel(l).snapshot()).tutor?.text).toBe('Not that one.');
  });

  it("without a phaseRefusal the lesson's line is unchanged", () => {
    const l = toy({ steps: [held(), { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] }] });
    const out = first(l);
    expect(runLesson(l, noteMiss(out.progress, undefined, 'phase-skip'), createTableModel(l).snapshot()).tutor?.text).toBe('One phase at a time. Next is Upkeep.');
  });

  it("shows the step's refusalPreview with its refusal lines, and a card's own preview with its own line", () => {
    const [ann, bea, cal] = (['Ann', 'Bea', 'Cal'] as const).map((name) => ({ seat: 0 as const, name }));
    const step = held({
      bubble: { text: 'Do the thing.', mood: 'question', preview: ann },
      refusalPreview: bea,
      phaseRefusal: 'X',
      notThisCard: [{ card: cal, line: 'Not Cal.', preview: cal }],
    });
    const l = toy({ steps: [step, { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] }] });
    const model = createTableModel(l);
    const out = first(l);
    const said = (cardId?: string, reason?: 'phase-skip') => runLesson(l, noteMiss(out.progress, cardId, reason), model.snapshot()).tutor;
    expect(out.tutor).toMatchObject({ text: 'Do the thing.', preview: ann });
    expect(said()).toMatchObject({ text: 'Not that one.', preview: bea });
    expect(said(undefined, 'phase-skip')).toMatchObject({ text: 'X', preview: bea });
    expect(said(model.cards().find((c) => c.def.name === 'Cal')!.id)).toMatchObject({ text: 'Not Cal.', preview: cal });
  });

  it("says a step's refusals where its own line is said (Bubble.place), and gives no place to a line without one", () => {
    const cal = { seat: 0 as const, name: 'Cal' };
    const done: Step = { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] };
    const step = held({ bubble: { text: 'Do the thing.', mood: 'question', place: 'battle' }, phaseRefusal: 'X', notThisCard: [{ card: cal, line: 'Not Cal.' }] });
    const l = toy({ steps: [step, done] });
    const model = createTableModel(l);
    const out = first(l);
    const said = (cardId?: string, reason?: 'phase-skip') => runLesson(l, noteMiss(out.progress, cardId, reason), model.snapshot()).tutor;
    expect(out.tutor?.place).toBe('battle');
    expect(said()?.place).toBe('battle');
    expect(said(undefined, 'phase-skip')?.place).toBe('battle');
    expect(said(model.cards().find((c) => c.def.name === 'Cal')!.id)?.place).toBe('battle');

    const plain = toy({ steps: [held({ phaseRefusal: 'X' }), done] });
    const plainOut = first(plain);
    expect(plainOut.tutor).not.toHaveProperty('place');
    expect(runLesson(plain, noteMiss(plainOut.progress), createTableModel(plain).snapshot()).tutor).not.toHaveProperty('place');
  });

  // On the table a forward move on a step that opens no phase is 'phase-not-now',
  // which the step's line does not answer. So a step with its own refusal and no
  // phase to expect opens none, and the table refuses a move ahead as a skip.
  it('a step with a phaseRefusal and no phase expected opens no phase, so a move ahead is a skip', () => {
    const l = toy({ steps: [held({ phaseRefusal: 'X' }), { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] }] });
    const gate = first(l).gate;
    expect(gate.phases).toEqual([]);
    const view = (currentPhase: string): GateTableView => ({ findCard: () => undefined, seatOfPlayer: () => undefined, mySeat: 0, battleAttackerSeat: '', currentPhase });
    expect(judgeGatedCall(gate, 'setPhase', ['preparation'], view('draw'))).toMatchObject({ allowed: false, denied: { detail: 'phase-skip' } });
    expect(judgeGatedCall(gate, 'setPhase', ['draw'], view('upkeep'))).toMatchObject({ allowed: false, denied: { detail: 'phase-back' } });
  });

  it('a step with neither field keeps its gate as it was', () => {
    const l = toy({ steps: [held(), { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] }] });
    expect(first(l).gate.phases).toBeUndefined();
  });
});

describe('lessons without the flag', () => {
  it('still have their phase set', async () => {
    const model = createTableModel(lostSoulsLesson);
    let reached: RunnerOutput | null = null;
    class Stop extends Error {}
    await playLesson(lostSoulsLesson, model, {
      onOutput: (out) => {
        if (!reached && out.stepId === 'attack-1' && out.next.kind === 'wait') {
          reached = out;
          throw new Stop();
        }
      },
    }).catch((e) => {
      if (!(e instanceof Stop)) throw e;
    });
    expect(reached).not.toBeNull();
    expect(model.snapshot().phase).toBe('battle');
    expect((reached as unknown as RunnerOutput).gate.phases).toBeUndefined();
  });
});
