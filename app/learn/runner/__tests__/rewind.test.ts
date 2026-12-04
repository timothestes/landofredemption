// Rewind steps: a route that ends by putting the table back to how it was
// when an earlier `do` step began, so the learner chooses again. The trap
// plays out, Tim says why, the cards go back and the battle stays open.
// Played on the in-memory table model, with the whole-script battle check.

import { describe, expect, it } from 'vitest';
import { judgeGatedCall, type GateTableView } from '@/app/play/lesson/lessonGate';
import type { CardRef, Lesson, LessonCard, LessonCardType } from '../../lessons/types';
import {
  EMPTY_GATE,
  expectedDeck,
  findCard,
  runLesson,
  startProgress,
  type LessonGate,
  type LessonProgress,
  type RunnerOutput,
} from '../lessonRunner';
import { parseSavedPosition, resumeProgress, toSavedPosition } from '../lessonResume';
import { createTableModel, type TableModel } from '../tableModel';
import { withBattleChecks, type BattleChecks } from './battleChecks';
import { learnerActs, learnerChooses, playLesson } from './playLesson';

const card = (name: string, type: LessonCardType, strength: string, toughness: string): LessonCard => ({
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

const JOAB = card('Joab', 'Hero', '6', '6');
const ABISHAI = card('Abishai', 'Hero', '3', '3');
const COURAGE = card('Courage', 'GE', '1', '0');
const DEEP_ONE = card('Deep One', 'Hero', '1', '1');
const DEEP_TWO = card('Deep Two', 'Hero', '1', '1');
const GUARD = card('Guard', 'Evil Character', '7', '7');
const SECOND_GUARD = card('Second Guard', 'Evil Character', '2', '2');
const FAR_ONE = card('Far One', 'Evil Character', '1', '1');

const mine = (c: LessonCard): CardRef => ({ seat: 0, name: c.name });
const theirs = (c: LessonCard): CardRef => ({ seat: 1, name: c.name });
const myHand = { zone: 'hand', seat: 0 } as const;
const myBattle = { zone: 'battle', seat: 0 } as const;
const inBattle = (c: LessonCard) => ({ type: 'cardInBattle', card: mine(c), side: 0 }) as const;
const trap = { branch: 'which', id: 'trap' };

/**
 * Joab attacks and the Guard blocks. Then the learner plays Courage or bands
 * in Abishai. Courage is the trap: a second guard blocks, Joab goes under
 * the learner's deck, Tim says why, and the table goes back to the choice.
 * The band carries on with the main script.
 */
const lesson: Lesson = {
  id: 'rewind',
  learnerSeat: 0,
  firstSeat: 0,
  learnerRunsPhases: true,
  seats: [
    { displayName: 'You', deck: [JOAB, ABISHAI, COURAGE, DEEP_ONE, DEEP_TWO], handSize: 3 },
    { displayName: 'Opponent', deck: [GUARD, SECOND_GUARD, FAR_ONE], handSize: 2 },
  ],
  stopped: { text: 'Stopped.', mood: 'sad' },
  steps: [
    {
      id: 'attack',
      kind: 'do',
      bubble: { text: 'Attack with Joab.', mood: 'question', pointAt: { kind: 'card', card: mine(JOAB) } },
      allow: { moves: [{ card: mine(JOAB), from: myHand, to: myBattle }] },
      expect: [inBattle(JOAB)],
      notThatOne: ['Joab.'],
    },
    { id: 'block', kind: 'opponent', bubble: { text: 'The Guard blocks.', mood: 'surprised' }, actions: [{ type: 'block', character: theirs(GUARD) }] },
    {
      id: 'read',
      kind: 'say',
      banner: 'Guard: 7 / 7',
      bubbles: [
        // Rings Courage: the choice's moves are live from here (an early move).
        { text: 'You hold Courage.', mood: 'happy', pointAt: { kind: 'card', card: mine(COURAGE) } },
        { text: 'Abishai could band in instead.', mood: 'happy' },
      ],
    },
    {
      id: 'enhance',
      kind: 'do',
      banner: 'Guard: 7 / 7',
      bubble: { text: 'Play Courage, or band in Abishai.', mood: 'question' },
      // The band first: the test learner takes the first move, the right one.
      allow: {
        moves: [
          { card: mine(ABISHAI), from: myHand, to: myBattle },
          { card: mine(COURAGE), from: myHand, to: myBattle },
        ],
      },
      expect: [{ type: 'anyOf', of: [inBattle(ABISHAI), inBattle(COURAGE)] }],
      notThatOne: ['Courage or Abishai.'],
    },
    { id: 'which', kind: 'branch', routes: [{ id: 'trap', when: inBattle(COURAGE) }] },
    {
      id: 'answer',
      kind: 'opponent',
      route: trap,
      // A card's ability takes Joab out of the battle, which the battle check wants said.
      leavesBattleByAbility: [mine(JOAB)],
      bubble: { text: 'A second guard blocks, and Joab goes under your deck.', mood: 'surprised' },
      actions: [{ type: 'block', character: theirs(SECOND_GUARD) }, { type: 'underdeck', card: mine(JOAB) }],
    },
    {
      id: 'why',
      kind: 'say',
      route: trap,
      banner: 'Joab is gone',
      bubbles: [{ text: 'Courage was not enough.', mood: 'sad' }, { text: "Let's take that back. Choose again.", mood: 'happy' }],
    },
    { id: 'take-back', kind: 'rewind', route: trap, to: 'enhance' },
    { id: 'after', kind: 'say', bubbles: [{ text: 'Abishai it is.', mood: 'happy' }] },
    { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] },
  ],
};

const at = (model: TableModel, ref: CardRef) => findCard(model.snapshot(), ref)!;
const deckOf = (model: TableModel, seat: 0 | 1) =>
  model.snapshot().cards.filter((c) => c.zone === 'deck' && c.ownerSeat === seat).sort((a, b) => a.zoneIndex - b.zoneIndex).map((c) => c.name);
/** Where every card out of a deck lies: zone, owner and spot. */
const layout = (model: TableModel) =>
  model.snapshot().cards.filter((c) => c.zone !== 'deck').map((c) => ({ name: c.name, zone: c.zone, owner: c.ownerSeat, x: c.posX, y: c.posY }));
/** The steps the learner saw, in order, each once. */
const shown = (trace: RunnerOutput[]) => trace.map((t) => t.stepId).filter((id, i, all) => id !== all[i - 1]);
/** The gate with only `c`'s move left in it: the learner picks that card. */
const only = (gate: LessonGate, c: LessonCard): LessonGate => ({ ...gate, moves: gate.moves.filter((m) => m.cardName === c.name) });
/** At the choice, waiting on the learner. */
const atChoice = (o: RunnerOutput) => o.stepId === 'enhance' && o.next.kind === 'wait';

class Stop extends Error {}

/**
 * Plays on from `start` (and the learner follows Tim) until the runner first
 * gives an answer `when` likes, and returns that answer without acting on it.
 * Every answer on the way goes to `trace`.
 */
async function playUntil(
  checks: BattleChecks,
  start: LessonProgress,
  when: (o: RunnerOutput) => boolean,
  trace: RunnerOutput[] = [],
): Promise<RunnerOutput> {
  let reached: RunnerOutput | null = null;
  await playLesson(lesson, checks.model, {
    start,
    onOutput: (o) => {
      checks.see(o);
      trace.push(o);
      if (when(o)) {
        reached = o;
        throw new Stop();
      }
    },
  }).catch((e) => {
    if (!(e instanceof Stop)) throw e;
  });
  if (!reached) throw new Error('never reached');
  return reached;
}

/** A new table with the battle checks on, played to the choice. */
async function toChoice() {
  const checks = withBattleChecks(lesson, createTableModel(lesson));
  const choice = await playUntil(checks, startProgress(), atChoice);
  return { checks, model: checks.model, choice };
}

/** The learner plays Courage at the choice; the trap plays out and the table goes back. */
async function springTrap(checks: BattleChecks, choice: RunnerOutput) {
  await learnerActs(checks.model, only(choice.gate, COURAGE));
  const trace: RunnerOutput[] = [];
  const back = await playUntil(checks, choice.progress, atChoice, trace);
  return { back, trace };
}

describe('a rewind step', () => {
  it('rewind puts the enhancement back in hand and the battle stays open', async () => {
    const { checks, model, choice } = await toChoice();
    const before = layout(model);

    const { back, trace } = await springTrap(checks, choice);
    expect(shown(trace)).toEqual(['answer', 'why', 'take-back', 'enhance']);

    // The cards go back without a word: the line before stays up, and its banner.
    const rewinding = trace.filter((o) => o.stepId === 'take-back');
    expect(rewinding.length).toBeGreaterThan(0);
    for (const o of rewinding) {
      expect(o).toMatchObject({ status: 'loading', banner: 'Joab is gone', gate: EMPTY_GATE, thinking: false });
      expect(o.tutor).toMatchObject({ text: "Let's take that back. Choose again.", showNext: false });
    }
    expect(rewinding[0].next).toMatchObject({ kind: 'repair', silent: true });

    // Back at the choice: its own line, nothing counted as a mistake, the branch forgotten.
    expect(back).toMatchObject({ status: 'do', stepId: 'enhance', banner: 'Guard: 7 / 7' });
    expect(back.tutor!.text).toBe('Play Courage, or band in Abishai.');
    expect(back.progress.missCount).toBe(0);
    expect(back.progress.routes).toEqual({});
    expect(back.gate.moves.map((m) => m.cardName)).toEqual([ABISHAI.name, COURAGE.name]);

    // Courage is in hand, the second guard back in theirs, and the battle is still open.
    expect(at(model, mine(COURAGE))).toMatchObject({ zone: 'hand', ownerSeat: 0 });
    expect(at(model, theirs(SECOND_GUARD))).toMatchObject({ zone: 'hand', ownerSeat: 1 });
    expect(model.snapshot().battleState).toBe('active');
    const sameZones = (l: ReturnType<typeof layout>) => l.map(({ name, zone, owner }) => ({ name, zone, owner })).sort((a, b) => a.name.localeCompare(b.name));
    expect(sameZones(layout(model))).toEqual(sameZones(before));
    // Taking the second guard back out of the battle is not a battle move.
    expect(checks.problems).toEqual([]);
  });

  it('rewind brings an underdecked Hero back into battle from the deck', async () => {
    const { checks, model, choice } = await toChoice();
    const joab = at(model, mine(JOAB));
    const spot = { x: joab.posX, y: joab.posY };
    expect(joab.zone).toBe('battle');

    await learnerActs(model, only(choice.gate, COURAGE));
    const why = await playUntil(checks, choice.progress, (o) => o.stepId === 'why');
    // The trap has put Joab under the deck, and the battle is still open.
    expect(at(model, mine(JOAB)).zone).toBe('deck');
    expect(deckOf(model, 0)).toEqual([DEEP_ONE.name, DEEP_TWO.name, JOAB.name]);
    expect(model.snapshot().battleState).toBe('active');

    const back = await playUntil(checks, why.progress, atChoice);
    expect(at(model, mine(JOAB))).toMatchObject({ zone: 'battle', ownerSeat: 0, posX: spot.x, posY: spot.y });
    // The deck is as the script has it at the choice: the trap never happened.
    expect(deckOf(model, 0)).toEqual([DEEP_ONE.name, DEEP_TWO.name]);
    expect(deckOf(model, 0)).toEqual(expectedDeck(lesson, back.progress.stepIndex, 0, back.progress.routes));
    expect(checks.problems).toEqual([]);
  });

  it('after a rewind the same trap springs again', async () => {
    const { checks, model, choice } = await toChoice();
    const first = await springTrap(checks, choice);
    const second = await springTrap(checks, first.back);
    expect(shown(second.trace)).toEqual(['answer', 'why', 'take-back', 'enhance']);
    // The same lines, the same way.
    const lines = (trace: RunnerOutput[]) => trace.map((o) => o.tutor?.text).filter((t, i, all) => t !== all[i - 1]);
    expect(lines(second.trace)).toEqual(lines(first.trace));
    expect(at(model, mine(JOAB)).zone).toBe('battle');
    expect(at(model, mine(COURAGE)).zone).toBe('hand');

    // Then the band: the main script, to the end.
    const rest = await playLesson(lesson, model, { start: second.back.progress, onOutput: checks.see });
    expect(rest.out.status).toBe('complete');
    expect(rest.out.progress.routes).toEqual({ which: 'main' });
    expect(shown(rest.trace)).toEqual(['enhance', 'after', 'done']);
    expect(checks.problems).toEqual([]);
  });

  it("moves during a route's opponent steps are refused", async () => {
    const { checks, model, choice } = await toChoice();
    const { trace } = await springTrap(checks, choice);
    const playOut = trace.filter((o) => o.stepId === 'answer');
    expect(playOut.length).toBeGreaterThan(0);

    const view: GateTableView = {
      findCard: (id) => model.snapshot().cards.find((c) => c.id === id),
      seatOfPlayer: (id) => (id === '10' ? 0 : id === '20' ? 1 : undefined),
      mySeat: 0,
      battleAttackerSeat: '0',
      currentPhase: model.snapshot().phase,
    };
    const abishai = at(model, mine(ABISHAI)).id;
    const courage = at(model, mine(COURAGE)).id;
    for (const o of playOut) {
      expect(o.gate).toEqual(EMPTY_GATE);
      // A card picked up, dropped in battle, the phase bar, End Turn: all refused.
      for (const [name, args] of [
        ['moveCard', [abishai, 'battle', 0, '0.7', '0.2', '']],
        ['enterBattle', [abishai, '0.7', '0.2']],
        ['moveCard', [courage, 'hand', 0, '', '', '10']],
        ['setPhase', ['discard']],
        ['endTurn', []],
      ] as const) {
        expect(judgeGatedCall(o.gate, name, args, view).allowed, `${name} at ${o.stepId}`).toBe(false);
      }
    }
    // The trap's line and the rewind allow nothing either.
    for (const o of trace.filter((t) => t.stepId === 'why' || t.stepId === 'take-back')) expect(o.gate).toEqual(EMPTY_GATE);
  });

  it('resume keeps the route and the rewind baseline', async () => {
    const { checks, model, choice } = await toChoice();
    const before = layout(model);
    await learnerActs(model, only(choice.gate, COURAGE));
    // Reloaded mid-trap: the second guard is in, Joab not yet under the deck.
    const mid = await playUntil(checks, choice.progress, (o) => o.stepId === 'answer' && o.progress.actionIndex === 1);
    expect(at(model, theirs(SECOND_GUARD)).zone).toBe('battle');
    expect(at(model, mine(JOAB)).zone).toBe('battle');

    const game = { code: 'ABC234', gameId: '77' };
    const stored = JSON.stringify(toSavedPosition(lesson, game, mid.progress, 1000));
    const resumed = resumeProgress(lesson, game, parseSavedPosition(stored));
    expect(resumed).toMatchObject({ stepIndex: mid.progress.stepIndex, actionIndex: 1, routes: { which: 'trap' } });
    expect(Object.keys(resumed!.rewindBaselines)).toEqual(['enhance']);
    expect(resumed!.rewindBaselines).toEqual(mid.progress.rewindBaselines);

    const trace: RunnerOutput[] = [];
    const back = await playUntil(checks, resumed!, atChoice, trace);
    expect(shown(trace)).toEqual(['answer', 'why', 'take-back', 'enhance']);
    expect(back.progress).toMatchObject({ missCount: 0, routes: {} });
    // Every card back where it lay at the choice, Joab on his own spot.
    expect(layout(model)).toEqual(expect.arrayContaining(before.filter((c) => c.name === JOAB.name)));
    expect(at(model, mine(COURAGE)).zone).toBe('hand');
    expect(at(model, theirs(SECOND_GUARD)).zone).toBe('hand');
    expect(deckOf(model, 0)).toEqual([DEEP_ONE.name, DEEP_TWO.name]);
    expect(model.snapshot().battleState).toBe('active');
    expect(checks.problems).toEqual([]);
  });

  it('an early move into the trap still goes back to where the choice began', async () => {
    const checks = withBattleChecks(lesson, createTableModel(lesson));
    const model = checks.model;
    // Tim rings Courage a line early, and the learner plays it there and then.
    const ringed = await playUntil(checks, startProgress(), (o) => o.stepId === 'read' && o.gate.moves.length > 0);
    const before = layout(model);
    await learnerActs(model, only(ringed.gate, COURAGE));

    const trace: RunnerOutput[] = [];
    const back = await playUntil(checks, ringed.progress, atChoice, trace);
    expect(shown(trace)).toEqual(['answer', 'why', 'take-back', 'enhance']);
    expect(back.progress.missCount).toBe(0);
    expect(at(model, mine(COURAGE)).zone).toBe('hand');
    expect(layout(model)).toEqual(expect.arrayContaining(before.filter((c) => c.name === JOAB.name)));
    expect(model.snapshot().battleState).toBe('active');
  });

  it('a rewind that goes forward, to itself, or to no step, is a mistake in the script', () => {
    const model = createTableModel(lesson);
    for (const to of ['done', 'take-back', 'nowhere']) {
      const broken: Lesson = { ...lesson, steps: lesson.steps.map((s) => (s.kind === 'rewind' ? { ...s, to } : s)) };
      const atRewind = { ...startProgress(), stepIndex: broken.steps.findIndex((s) => s.kind === 'rewind'), routes: { which: 'trap' } };
      expect(() => runLesson(broken, atRewind, model.snapshot()), to).toThrow(/rewind/);
    }
  });
});

// Lesson 6: Make Bricks is named after the turn 3 trap only to a learner who
// saw it (Tim, 12/03). The rewind forgets the trap's route so the choice can
// branch again, but remembers that it took one back, and a branch can read that.
describe('a rewind remembers the route it took back', () => {
  const after = lesson.steps.findIndex((s) => s.id === 'after');
  const remembering: Lesson = {
    ...lesson,
    steps: [
      ...lesson.steps.slice(0, after),
      { id: 'seen', kind: 'branch', routes: [{ id: 'knows', when: { type: 'tookBack', branch: 'which' } }] },
      { id: 'you-saw', kind: 'say', route: { branch: 'seen', id: 'knows' }, bubbles: [{ text: 'You saw the trap.', mood: 'happy' }] },
      ...lesson.steps.slice(after),
    ],
  };

  async function play(trap: boolean) {
    const model = createTableModel(remembering);
    let sprung = false;
    return playLesson(remembering, model, {
      choose: { enhance: { card: mine(ABISHAI), to: myBattle } },
      fumble: trap
        ? async (o) => {
          if (o.stepId !== 'enhance' || sprung) return;
          sprung = true;
          await learnerChooses(model, o.gate, { card: mine(COURAGE), to: myBattle }, o.stepId);
        }
        : undefined,
    });
  }

  it('takes the route of a branch that reads it only after the trap was taken back', async () => {
    const sprung = await play(true);
    expect(sprung.out.status).toBe('complete');
    expect(shown(sprung.trace)).toContain('you-saw');
    expect(sprung.out.progress.takenBack).toEqual({ which: 'trap' });
    const straight = await play(false);
    expect(straight.out.status).toBe('complete');
    expect(shown(straight.trace)).not.toContain('you-saw');
    expect(straight.out.progress.takenBack).toBeUndefined();
  });

  it('keeps what it took back through a reload', () => {
    const game = { code: 'ABC234', gameId: '77' };
    const progress = { ...startProgress(), stepIndex: after, takenBack: { which: 'trap' } };
    const resumed = resumeProgress(remembering, game, parseSavedPosition(JSON.stringify(toSavedPosition(remembering, game, progress, 1000))));
    expect(resumed?.takenBack).toEqual({ which: 'trap' });
  });
});
