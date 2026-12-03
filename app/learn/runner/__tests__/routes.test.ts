// Branch steps and the routes they pick: a route's steps sit inline after
// their branch, run only when the branch took that route, and the script
// carries on after the last of them. Played on the in-memory table model,
// like the runner's other tests.

import { describe, expect, it } from 'vitest';
import type { CardRef, Lesson, LessonCard, LessonCardType, TableSnapshot } from '../../lessons/types';
import {
  expectedDeck,
  findCard,
  finishOpponentStep,
  nextBubble,
  runLesson,
  startProgress,
  type RunnerOutput,
} from '../lessonRunner';
import { runOpponentAction } from '../opponentDriver';
import { createTableModel, type TableModel } from '../tableModel';
import { playLesson } from './playLesson';

const card = (name: string, type: LessonCardType, strength = '', toughness = ''): LessonCard => ({
  key: name.toLowerCase().replace(/[^a-z]+/g, '-'),
  name,
  type,
  brigade: type === 'Hero' ? 'Gold' : 'Black',
  strength,
  toughness,
  alignment: type === 'Hero' ? 'Good' : 'Evil',
  reference: '',
  ability: '',
  identifier: '',
  cardSet: 'Lesson',
  cardImgFile: '',
});

const ELI = card('Eli', 'Hero', '8', '8');
const JEPHTHAH = card('Jephthah', 'Hero', '7', '4');
const HANNAH = card('Hannah', 'Hero', '2', '2');
const DEEP_ONE = card('Deep One', 'Hero', '1', '1');
const DEEP_TWO = card('Deep Two', 'Hero', '1', '1');
const FOE_ONE = card('Foe One', 'Evil Character', '1', '1');
const FOE_TWO = card('Foe Two', 'Evil Character', '1', '1');

const mine = (name: string): CardRef => ({ seat: 0, name });
const myHand = { zone: 'hand', seat: 0 } as const;
const myTerritory = { zone: 'territory', seat: 0 } as const;
const inTerritory = (name: string) => ({ type: 'cardInZone', card: mine(name), zone: 'territory', seat: 0 }) as const;

/**
 * The learner puts Eli or Jephthah in their territory. Branch `which` then
 * takes route `eli` when Eli is there, or route `second` when `second` is
 * (Jephthah, or Hannah, whom the step never moves). Route `second` also mills
 * the top of the learner's deck. Then the main script carries on.
 */
const routed = (second = JEPHTHAH.name): Lesson => ({
  id: 'routes',
  learnerSeat: 0,
  firstSeat: 0,
  seats: [
    { displayName: 'You', deck: [ELI, JEPHTHAH, HANNAH, DEEP_ONE, DEEP_TWO], handSize: 3 },
    { displayName: 'Opponent', deck: [FOE_ONE, FOE_TWO], handSize: 1 },
  ],
  stopped: { text: 'Stopped.', mood: 'sad' },
  steps: [
    {
      id: 'pick',
      kind: 'do',
      banner: 'Pick one',
      bubble: { text: 'Put Eli or Jephthah in your territory.', mood: 'question' },
      allow: {
        moves: [
          { card: mine(ELI.name), from: myHand, to: myTerritory },
          { card: mine(JEPHTHAH.name), from: myHand, to: myTerritory },
        ],
      },
      expect: [{ type: 'anyOf', of: [inTerritory(ELI.name), inTerritory(JEPHTHAH.name)] }],
      notThatOne: ['Eli or Jephthah.'],
    },
    {
      id: 'which',
      kind: 'branch',
      routes: [
        { id: 'eli', when: inTerritory(ELI.name) },
        { id: 'second', when: inTerritory(second) },
      ],
    },
    { id: 'eli-line', kind: 'say', route: { branch: 'which', id: 'eli' }, bubbles: [{ text: 'Eli it is.', mood: 'happy' }] },
    { id: 'second-line', kind: 'say', route: { branch: 'which', id: 'second' }, bubbles: [{ text: 'The other one.', mood: 'happy' }] },
    {
      id: 'second-mill',
      kind: 'opponent',
      route: { branch: 'which', id: 'second' },
      abilityEffect: true,
      bubble: { text: 'Your top card goes to discard.', mood: 'surprised' },
      actions: [{ type: 'fromDeck', cards: [mine(DEEP_ONE.name)], to: 'discard' }],
    },
    { id: 'after', kind: 'say', bubbles: [{ text: 'Back on the main script.', mood: 'happy' }] },
    { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] },
  ],
});

const indexOf = (l: Lesson, id: string) => l.steps.findIndex((s) => s.id === id);
const idOf = (model: TableModel, name: string) => findCard(model.snapshot(), mine(name))!.id;
const deckOf = (model: TableModel) =>
  model.snapshot().cards.filter((c) => c.zone === 'deck' && c.ownerSeat === 0).sort((a, b) => a.zoneIndex - b.zoneIndex).map((c) => c.name);
/** The steps the learner saw, in order, each once. */
const shown = (trace: RunnerOutput[]) => trace.map((t) => t.stepId).filter((id, i, all) => id !== all[i - 1]);

/** At `pick` with its gate open, then the learner puts `name` in their territory. */
async function choose(l: Lesson, name: string): Promise<{ model: TableModel; out: RunnerOutput }> {
  const model = createTableModel(l);
  const first = runLesson(l, startProgress(), model.snapshot());
  expect(first.stepId).toBe('pick');
  await model.moveCard(idOf(model, name), 'territory', '0.3', '0.4', 0);
  return { model, out: runLesson(l, first.progress, model.snapshot()) };
}

describe('a branch step', () => {
  it('takes the matching route and skips the other', async () => {
    const l = routed();
    // Eli: route `eli`, whose step comes first.
    const eli = await playLesson(l, createTableModel(l));
    expect(eli.out.status).toBe('complete');
    expect(eli.out.progress.routes).toEqual({ which: 'eli' });
    expect(shown(eli.trace)).toEqual(['pick', 'eli-line', 'after', 'done']);

    // Jephthah: route `second`, past route `eli`'s step.
    const { model, out } = await choose(l, JEPHTHAH.name);
    expect(out.stepId).toBe('second-line');
    expect(out.progress.routes).toEqual({ which: 'second' });
    const rest = await playLesson(l, model, { start: out.progress });
    expect(shown([out, ...rest.trace])).toEqual(['second-line', 'second-mill', 'after', 'done']);
  });

  it('records main when no route matches and skips every route step', async () => {
    const l = routed(HANNAH.name);
    const { model, out } = await choose(l, JEPHTHAH.name);
    expect(out.stepId).toBe('after');
    expect(out.progress.routes).toEqual({ which: 'main' });
    const rest = await playLesson(l, model, { start: out.progress });
    expect(shown([out, ...rest.trace])).toEqual(['after', 'done']);
    // Nothing of route `second` was played: the deck is as dealt.
    expect(deckOf(model)).toEqual([DEEP_ONE.name, DEEP_TWO.name]);
  });

  it('rejoins the main script after the route', async () => {
    const l = routed();
    // From the end of route `eli`, Next goes past route `second` to the main script.
    const eli = await choose(l, ELI.name);
    expect(eli.out.stepId).toBe('eli-line');
    const next = nextBubble(l, eli.out.progress);
    expect(next).toMatchObject({ stepIndex: indexOf(l, 'after'), bubbleIndex: 0, routes: { which: 'eli' } });
    expect(runLesson(l, next, eli.model.snapshot()).stepId).toBe('after');

    // From the end of route `second`, the opponent step's line has its reading time and then the main script.
    const second = await choose(l, JEPHTHAH.name);
    let out = runLesson(l, nextBubble(l, second.out.progress), second.model.snapshot());
    for (let i = 0; i < 20 && out.next.kind !== 'linger'; i++) {
      if (out.next.kind === 'opponent') await runOpponentAction(out.next.action, second.model);
      out = runLesson(l, out.progress, second.model.snapshot());
    }
    expect(out).toMatchObject({ stepId: 'second-mill', next: { kind: 'linger' } });
    const after = runLesson(l, finishOpponentStep(l, out.progress), second.model.snapshot());
    expect(after.stepId).toBe('after');
    expect(after.progress.routes).toEqual({ which: 'second' });
  });

  it('scriptAt ignores the steps of an untaken route', async () => {
    const l = routed();
    const after = indexOf(l, 'after');
    // Route `second` mills Deep One; the other routes leave the deck alone.
    expect(expectedDeck(l, after, 0, { which: 'eli' })).toEqual([DEEP_ONE.name, DEEP_TWO.name]);
    expect(expectedDeck(l, after, 0, { which: 'main' })).toEqual([DEEP_ONE.name, DEEP_TWO.name]);
    expect(expectedDeck(l, after, 0, { which: 'second' })).toEqual([DEEP_TWO.name]);

    // Played, each route leaves the table's deck where the script says.
    for (const name of [ELI.name, JEPHTHAH.name]) {
      const model = createTableModel(l);
      let atAfter: RunnerOutput | null = null;
      await playLesson(l, model, {
        onOutput: (o) => { if (o.stepId === 'after') atAfter ??= o; },
        fumble: async (o) => { if (o.stepId === 'pick') await model.moveCard(idOf(model, name), 'territory', '0.3', '0.4', 0); },
      });
      expect(atAfter, name).not.toBeNull();
      const { progress } = atAfter!;
      expect(deckOf(model), name).toEqual(expectedDeck(l, progress.stepIndex, 0, progress.routes));
    }
  });

  it('branch waits for a settled table', async () => {
    const l = routed();
    const model = createTableModel(l);
    const first = runLesson(l, startProgress(), model.snapshot());
    await model.moveCard(idOf(model, ELI.name), 'territory', '0.3', '0.4', 0);
    const table = model.snapshot();
    // Mid-update: Hannah shows in the battle zone, and no battle is open.
    const midUpdate: TableSnapshot = {
      ...table,
      battleState: '',
      cards: table.cards.map((c) => (c.name === HANNAH.name ? { ...c, zone: 'battle', posX: 0.5, posY: 0.3 } : c)),
    };
    const waiting = runLesson(l, first.progress, midUpdate);
    expect(waiting).toMatchObject({ stepId: 'which', status: 'loading', next: { kind: 'wait' } });
    expect(waiting.progress.stepIndex).toBe(indexOf(l, 'which'));
    expect(waiting.progress.routes).toEqual({});

    // At rest, it picks.
    const settled = runLesson(l, waiting.progress, model.snapshot());
    expect(settled.stepId).toBe('eli-line');
    expect(settled.progress.routes).toEqual({ which: 'eli' });
  });

  it('a waiting branch keeps the line and the banner of the step before it', async () => {
    const l = routed();
    const model = createTableModel(l);
    const first = runLesson(l, startProgress(), model.snapshot());
    expect(first).toMatchObject({ stepId: 'pick', banner: 'Pick one' });
    await model.moveCard(idOf(model, ELI.name), 'territory', '0.3', '0.4', 0);
    const table = model.snapshot();
    const midUpdate: TableSnapshot = {
      ...table,
      battleState: '',
      cards: table.cards.map((c) => (c.name === HANNAH.name ? { ...c, zone: 'battle', posX: 0.5, posY: 0.3 } : c)),
    };
    const waiting = runLesson(l, first.progress, midUpdate);
    expect(waiting).toMatchObject({ stepId: 'which', status: 'loading', banner: 'Pick one', gate: { moves: [], controls: [] } });
    // Tim's line stays up while the table comes to rest, with nothing to tap on it.
    expect(waiting.tutor).toEqual({ ...first.tutor, showNext: false });
  });
});
