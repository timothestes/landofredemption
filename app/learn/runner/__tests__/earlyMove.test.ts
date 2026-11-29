// A move made early. Tim rings a card in a `say` step a line or two before
// the `do` step that asks for it to be moved, and a ringed card looks ready to
// move. From the bubble that rings it, the next step's moves are live: the
// move is taken, and the lesson goes on past the `do` step.
//
// Played on the first-battle lesson, whose Strength, Honey from a Lion and
// Egyptian Charioteers are the cards the site owner tried to move early.

import { describe, expect, it } from 'vitest';
import {
  EGYPTIAN_CHARIOTEERS, HONEY_FROM_A_LION, SAMSON, STRENGTH,
} from '../../lessons/firstBattle/cards';
import { firstBattleLesson as lesson } from '../../lessons/firstBattle/lesson';
import type { CardRef, Lesson, Step } from '../../lessons/types';
import {
  canDropOn,
  canPickUp,
  failLesson,
  findCard,
  finishOpponentStep,
  movesInSight,
  nextBubble,
  runLesson,
  soulsRedeemed,
  startProgress,
  type LessonProgress,
  type RunnerOutput,
} from '../lessonRunner';
import { parseSavedPosition, resumeProgress, toSavedPosition } from '../lessonResume';
import { runOpponentAction, runRepairs } from '../opponentDriver';
import { createTableModel, type TableModel } from '../tableModel';
import { learnerActs, playLesson } from './playLesson';

const samson: CardRef = { seat: 0, name: SAMSON.name };
const strength: CardRef = { seat: 0, name: STRENGTH.name };
const honey: CardRef = { seat: 0, name: HONEY_FROM_A_LION.name };
const charioteers: CardRef = { seat: 0, name: EGYPTIAN_CHARIOTEERS.name };

const NOTHING = { moves: [], controls: [], menus: [], notes: [] };
const at = (model: TableModel, ref: CardRef) => findCard(model.snapshot(), ref)!;
const intoBattle = (model: TableModel, ref: CardRef) => ({
  moves: [{ cardId: at(model, ref).id, cardName: ref.name, to: [{ zone: 'battle', seat: 0 }] }],
  controls: [],
  menus: [],
  notes: [],
});
const stepIndex = (id: string) => lesson.steps.findIndex((s) => s.id === id);

class Stop extends Error {}

/** The model and the runner's answer when `stepId` first waits on the learner. */
async function playTo(stepId: string, script: Lesson = lesson): Promise<{ model: TableModel; out: RunnerOutput }> {
  const model = createTableModel(script);
  let reached: RunnerOutput | null = null;
  await playLesson(script, model, {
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
async function settle(model: TableModel, progress: LessonProgress, script: Lesson = lesson): Promise<RunnerOutput> {
  for (let i = 0; i < 50; i++) {
    const out = runLesson(script, progress, model.snapshot());
    progress = out.progress;
    if (out.next.kind === 'wait') return out;
    if (out.next.kind === 'linger') {
      progress = finishOpponentStep(script, progress);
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

/** The learner taps Next. */
const tapNext = (model: TableModel, out: RunnerOutput) => settle(model, nextBubble(lesson, out.progress));

/** From the first line of `losing`, Next to the line that rings Strength (its fourth). */
const strengthLine = async (model: TableModel, first: RunnerOutput) =>
  tapNext(model, await tapNext(model, await tapNext(model, first)));

describe('a move made early: the card Tim has just ringed', () => {
  it('Strength: live from the bubble that rings it, and playing it skips the instruction', async () => {
    const { model, out: first } = await playTo('losing');
    // "Goliath is 12 / 12 …" and "You are losing …": nothing is ringed yet.
    expect(first.gate).toEqual(NOTHING);
    const second = await tapNext(model, first);
    expect(second.highlight).toEqual({ kind: 'battleBanner' });
    expect(second.gate).toEqual(NOTHING);
    // "A card's brigade is the colour of the box …": Samson is ringed, but he
    // is not the card to move, so this must-read line still opens nothing.
    const brigade = await tapNext(model, second);
    expect(brigade.highlight).toMatchObject({ kind: 'card', card: samson });
    expect(brigade.gate).toEqual(NOTHING);

    // "You hold an enhancement called Strength."
    const third = await tapNext(model, brigade);
    expect(third).toMatchObject({ stepId: 'losing', status: 'say', next: { kind: 'wait' } });
    expect(third.highlight).toMatchObject({ kind: 'card', card: strength });
    expect(third.tutor).toMatchObject({ showNext: true });
    expect(third.gate).toEqual(intoBattle(model, strength));
    expect(canPickUp(third.gate, at(model, strength).id)).toBe(true);
    expect(canDropOn(third.gate, at(model, strength).id, 'battle', 0)).toBe(true);
    expect(canDropOn(third.gate, at(model, strength).id, 'discard', 0)).toBe(false);
    expect(canPickUp(third.gate, at(model, honey).id)).toBe(false);

    await learnerActs(model, third.gate);
    const after = runLesson(lesson, third.progress, model.snapshot());
    // Past `play-strength`, straight to what the card did.
    expect(after).toMatchObject({ stepId: 'numbers-2', status: 'say', next: { kind: 'wait' } });
    expect(after.progress).toMatchObject({ stepIndex: stepIndex('play-strength') + 1, bubbleIndex: 0, missCount: 0 });
    expect(at(model, strength)).toMatchObject({ zone: 'battle', ownerSeat: 0 });
  });

  it('Honey from a Lion: the same, one battle later', async () => {
    const { model, out: first } = await playTo('losing-again');
    expect(first.gate).toEqual(NOTHING);
    const second = await tapNext(model, first);
    expect(second.highlight).toMatchObject({ kind: 'card', card: honey });
    expect(second.gate).toEqual(intoBattle(model, honey));

    await learnerActs(model, second.gate);
    const after = runLesson(lesson, second.progress, model.snapshot());
    expect(after).toMatchObject({ stepId: 'numbers-3', status: 'say' });
    expect(after.progress.stepIndex).toBe(stepIndex('play-second') + 1);
  });

  it('Egyptian Charioteers: ringed by the first bubble, and still live on every later one', async () => {
    const { model, out: first } = await playTo('read-blocker');
    expect(first.highlight).toMatchObject({ kind: 'card', card: charioteers });
    expect(first.gate).toEqual(intoBattle(model, charioteers));
    let out = first;
    for (let i = 1; i < 4; i++) {
      out = await tapNext(model, out);
      expect(out.progress.bubbleIndex).toBe(i);
      expect(out.gate, `bubble ${i}`).toEqual(intoBattle(model, charioteers));
    }

    await learnerActs(model, out.gate);
    const after = runLesson(lesson, out.progress, model.snapshot());
    expect(after).toMatchObject({ stepId: 'numbers-1', status: 'say' });
    expect(after.progress.stepIndex).toBe(stepIndex('block-1') + 1);
    expect(at(model, charioteers)).toMatchObject({ zone: 'battle', ownerSeat: 0 });
  });

  it('the same card moved before Tim has ringed it still goes back', async () => {
    const { model, out } = await playTo('losing');
    await model.moveCard(at(model, strength).id, 'battle', '0.75', '0.05', null);
    const repair = runLesson(lesson, out.progress, model.snapshot());
    expect(repair.next).toEqual({
      kind: 'repair',
      repairs: [{ type: 'returnCard', cardId: at(model, strength).id, toZone: 'hand', toSeat: 0, at: null }],
      silent: true,
    });
    const after = await settle(model, out.progress);
    expect(after).toMatchObject({ stepId: 'losing', progress: { bubbleIndex: 0 } });
    expect(at(model, strength).zone).toBe('hand');
  });

  it('a different card moved early still goes back, and the ringed one stays live', async () => {
    const { model, out: first } = await playTo('losing');
    const third = await strengthLine(model, first);
    expect(third.gate).toEqual(intoBattle(model, strength));

    // Honey from a Lion is in the same hand, and is not the card Tim means.
    await model.moveCard(at(model, honey).id, 'battle', '0.75', '0.05', null);
    const repair = runLesson(lesson, third.progress, model.snapshot());
    expect(repair.next).toEqual({
      kind: 'repair',
      repairs: [{ type: 'returnCard', cardId: at(model, honey).id, toZone: 'hand', toSeat: 0, at: null }],
      silent: true,
    });
    // Tim is still on the line he was saying, and nothing is open while the card goes back.
    expect(repair.tutor).toEqual(third.tutor);
    expect(repair.gate).toEqual(NOTHING);

    const after = await settle(model, third.progress);
    expect(after).toMatchObject({ stepId: 'losing', progress: { bubbleIndex: 3, missCount: 0 } });
    expect(at(model, honey).zone).toBe('hand');
    expect(after.gate).toEqual(intoBattle(model, strength));
  });

  it('the ringed card put somewhere else goes back too', async () => {
    const { model, out: first } = await playTo('losing');
    const third = await strengthLine(model, first);
    await model.moveCard(at(model, strength).id, 'discard', '', '', 0);
    const after = await settle(model, third.progress);
    expect(after.stepId).toBe('losing');
    expect(at(model, strength).zone).toBe('hand');
    expect(after.gate).toEqual(intoBattle(model, strength));
  });

  it('slides an early card dropped on the wrong half of the battle over, then moves on', async () => {
    const { model, out: first } = await playTo('losing');
    const third = await strengthLine(model, first);
    await model.moveCard(at(model, strength).id, 'battle', '0.1', '0.05', null);

    const repair = runLesson(lesson, third.progress, model.snapshot());
    expect(repair.stepId).toBe('losing');
    expect(repair.next).toMatchObject({ kind: 'repair', silent: true, repairs: [{ type: 'returnCard', toZone: 'battle', toSeat: 0 }] });
    expect(repair.tutor).toEqual(third.tutor);

    const after = await settle(model, third.progress);
    expect(after.stepId).toBe('numbers-2');
    expect(at(model, strength).posX).toBeGreaterThanOrEqual(0.5);
  });

  // Dropping it on the Hero is what Tim asks for ("Play it on him in battle"),
  // and that is where it stays: on him, level with him, a third of a card
  // further out, drawn over him (the site owner, 2026-11-28).
  it('settles an early card dropped on top of the Hero onto him, a little further out, then moves on', async () => {
    const { model, out: first } = await playTo('losing');
    const third = await strengthLine(model, first);
    const hero = at(model, samson);
    await model.moveCard(at(model, strength).id, 'battle', String(hero.posX), '0.12', null);

    const repair = runLesson(lesson, third.progress, model.snapshot());
    expect(repair).toMatchObject({ stepId: 'losing', next: { kind: 'repair', silent: true } });
    expect(repair.tutor).toEqual(third.tutor);
    const after = await settle(model, third.progress);
    expect(after.stepId).toBe('numbers-2');
    const played = at(model, strength);
    expect(played.posY).toBe(hero.posY);
    expect((played.posX as number) - (hero.posX as number)).toBeCloseTo(model.snapshot().battleCardRelW / 3, 3);
    expect(played.zoneIndex).toBeGreaterThan(hero.zoneIndex);
    // Samson has not moved.
    expect(at(model, samson)).toMatchObject({ posX: hero.posX, posY: hero.posY });
  });

  it('sets the phase the move needs as soon as the card is ringed', async () => {
    // `phase-bar` is the step before: the turn bar has not been moved yet.
    const { model: before } = await playTo('phase-bar');
    expect(before.snapshot()).toMatchObject({ phase: 'draw', battleState: '' });

    // "This is Samson." rings him, and the step after it is the attack.
    const { model, out } = await playTo('read-hero');
    expect(model.snapshot()).toMatchObject({ phase: 'battle', battleState: 'active' });
    expect(out.gate).toEqual(intoBattle(model, samson));

    await learnerActs(model, out.gate);
    const after = runLesson(lesson, out.progress, model.snapshot());
    expect(after).toMatchObject({ stepId: 'unblocked', status: 'say' });
  });

  it('says which moves a line will open before its gate is open', async () => {
    // The line comes up first, then the turn bar is moved, then the gate
    // opens. Tim takes his place at the first word, clear of the way the
    // card will go, so that way has to be known from the first word too.
    const { model, out: before } = await playTo('phase-bar');
    const first = runLesson(lesson, nextBubble(lesson, before.progress), model.snapshot());
    expect(first).toMatchObject({ stepId: 'read-hero', next: { kind: 'setPhase' } });
    expect(first.gate).toEqual(NOTHING);
    expect(movesInSight(lesson, first, model.snapshot())).toEqual(intoBattle(model, samson).moves);

    // Once the gate is open, they are the gate's own.
    const { model: open, out } = await playTo('read-hero');
    expect(movesInSight(lesson, out, open.snapshot())).toEqual(out.gate.moves);

    // A line that rings nothing opens nothing.
    expect(movesInSight(lesson, before, model.snapshot())).toEqual([]);
  });

  it('leaves a control for its own step: Win Battle is not live while Tim explains it', async () => {
    const { model, out } = await playTo('unblocked');
    expect(out.gate).toEqual(NOTHING);
    expect((await tapNext(model, out)).gate).toEqual(NOTHING);
  });

  it('does not count a ring around several cards', async () => {
    // The same lesson, with the Charioteers' lines pointing at two cards at once.
    const together: Lesson = {
      ...lesson,
      steps: lesson.steps.map((s): Step =>
        s.id === 'read-blocker' && s.kind === 'say'
          ? { ...s, bubbles: s.bubbles.map((b) => ({ ...b, pointAt: { kind: 'cards', cards: [charioteers, strength] } })) }
          : s),
    };
    const { out } = await playTo('read-blocker', together);
    expect(out.highlight).toMatchObject({ kind: 'cards' });
    expect(out.gate).toEqual(NOTHING);
  });

  it('is still live after a reload, and a move that beat the reload is taken', async () => {
    const game = { code: 'ABC234', gameId: '77' };
    const reload = (progress: LessonProgress) =>
      resumeProgress(lesson, game, parseSavedPosition(JSON.stringify(toSavedPosition(lesson, game, progress, 1000))))!;

    const { model, out: first } = await playTo('losing');
    const third = await strengthLine(model, first);
    const again = runLesson(lesson, reload(third.progress), model.snapshot());
    expect(again).toMatchObject({ stepId: 'losing', progress: { bubbleIndex: 3 }, next: { kind: 'wait' } });
    expect(again.gate).toEqual(intoBattle(model, strength));

    await learnerActs(model, again.gate);
    const after = runLesson(lesson, reload(again.progress), model.snapshot());
    expect(after.stepId).toBe('numbers-2');
    expect(after.next.kind).not.toBe('repair');
  });
});

describe('a learner who moves every card as soon as it is ringed', () => {
  it('still wins the first-battle lesson, with nothing put back', async () => {
    const model = createTableModel(lesson);
    const seen = new Set<string>();
    let repairs = 0;
    let progress = startProgress();
    let out = runLesson(lesson, progress, model.snapshot());
    for (let i = 0; i < 2000 && out.status !== 'complete' && out.status !== 'stopped'; i++) {
      progress = out.progress;
      if (out.stepId) seen.add(out.stepId);
      const next = out.next;
      if (next.kind === 'opponent' || next.kind === 'setPhase') {
        expect(await runOpponentAction(next.action, model)).toEqual({ status: 'done' });
      } else if (next.kind === 'repair') {
        repairs++;
        await runRepairs(next.repairs, model);
      } else if (next.kind === 'linger') {
        progress = finishOpponentStep(lesson, progress);
      } else if (out.gate.moves.length + out.gate.controls.length > 0) {
        // Whatever is live is done at once, whether or not Tim has asked yet.
        await learnerActs(model, out.gate);
      } else if (out.tutor?.showNext) {
        progress = nextBubble(lesson, progress);
      } else {
        throw new Error(`waiting on nothing at ${out.stepId}`);
      }
      out = runLesson(lesson, progress, model.snapshot());
    }

    expect(out.status).toBe('complete');
    expect(repairs).toBe(0);
    expect(soulsRedeemed(model.snapshot(), 0)).toBe(4);
    // The instructions the learner got ahead of were never shown.
    expect(lesson.steps.map((s) => s.id).filter((id) => !seen.has(id) && id !== 'done')).toEqual([
      'attack-1', 'block-1', 'play-strength', 'play-second', 'block-2', 'play-evil', 'play-son-of-god',
    ]);
  });
});
