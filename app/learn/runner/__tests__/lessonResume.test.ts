import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ASAHEL, COME_AND_FIGHT, GIDEON, GOLIATH, HUSHAI, JEPHTHAH, JOAB, LOST_SOUL_WIDOW, SAMSON, STRENGTH, TALL_EGYPTIAN,
} from '../../lessons/firstBattle/cards';
import { firstBattleLesson } from '../../lessons/firstBattle/lesson';
import type { Lesson } from '../../lessons/types';
import {
  failLesson,
  findCard,
  finishOpponentStep,
  nextBubble,
  noteMiss,
  runLesson,
  startProgress,
  type LessonProgress,
  type RunnerOutput,
} from '../lessonRunner';
import {
  CONTINUE_OFFER_MS,
  canOfferContinue,
  clearSavedPosition,
  forgetLessonGame,
  lessonScriptVersion,
  parseSavedPosition,
  positionKey,
  readSavedPosition,
  resumeProgress,
  samePosition,
  toSavedPosition,
  writeSavedPosition,
  type LessonGameRef,
} from '../lessonResume';
import { runOpponentAction, runRepairs } from '../opponentDriver';
import { createTableModel, type TableModel } from '../tableModel';
import { learnerActs, playLesson } from './playLesson';

const hero = { seat: 0, name: SAMSON.name } as const;
const asahel = { seat: 1, name: ASAHEL.name } as const;

// A short lesson whose opponent steps are the awkward ones for a reload: an
// action that undoes the sign of the one before it (a card played to
// territory and then sent into battle), and a step whose own phase its only
// action moves on from.
const course: Lesson = {
  id: 'course',
  learnerSeat: 0,
  firstSeat: 0,
  seats: [
    { displayName: 'You', deck: [SAMSON, TALL_EGYPTIAN, GIDEON, JEPHTHAH, STRENGTH], handSize: 1 },
    { displayName: 'Opponent', deck: [LOST_SOUL_WIDOW, ASAHEL, JOAB, HUSHAI, GOLIATH, COME_AND_FIGHT], handSize: 1 },
  ],
  stopped: { text: 'Stopped.', mood: 'sad' },
  steps: [
    { id: 'hello', kind: 'say', bubbles: [{ text: 'Hello.', mood: 'happy' }, { text: 'This is Samson.', mood: 'happy' }] },
    {
      id: 'place',
      kind: 'do',
      phase: 'preparation',
      bubble: { text: 'Put Samson in your territory.', mood: 'question' },
      allow: { moves: [{ card: hero, from: { zone: 'hand', seat: 0 }, to: { zone: 'territory', seat: 0 } }] },
      expect: [{ type: 'cardInZone', card: hero, zone: 'territory', seat: 0 }],
      notThatOne: ['Not that one.', 'Samson.'],
    },
    {
      id: 'end',
      kind: 'do',
      bubble: { text: 'End your turn.', mood: 'question' },
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: 1 }],
      notThatOne: ['End your turn.'],
    },
    {
      id: 'opp',
      kind: 'opponent',
      phase: 'preparation',
      bubble: { text: 'Asahel attacks.', mood: 'surprised' },
      actions: [{ type: 'playToTerritory', card: asahel }, { type: 'attack', hero: asahel }],
    },
    { id: 'in-battle', kind: 'say', bubbles: [{ text: 'A battle is on.', mood: 'happy' }] },
    {
      id: 'opp-ends',
      kind: 'opponent',
      phase: 'battle',
      bubble: { text: 'They give up.', mood: 'happy' },
      actions: [{ type: 'endTurn' }],
    },
    { id: 'after', kind: 'say', bubbles: [{ text: 'Your turn again.', mood: 'happy' }] },
    { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [], note: '' },
  ],
};

const game: LessonGameRef = { code: 'ABC234', gameId: '77' };

/** A reload: what is saved goes to a string and comes back, and the runner starts from it. */
function reload(lesson: Lesson, progress: LessonProgress): LessonProgress {
  const stored = JSON.stringify(toSavedPosition(lesson, game, progress, 1000));
  const resumed = resumeProgress(lesson, game, parseSavedPosition(stored));
  if (!resumed) throw new Error('the saved position was not accepted');
  return resumed;
}

class Stop extends Error {}

/** The model and the runner's answer the first time `when` is true, having played the course up to there. */
async function reach(when: (out: RunnerOutput) => boolean): Promise<{ model: TableModel; out: RunnerOutput }> {
  const model = createTableModel(course);
  let reached: RunnerOutput | null = null;
  await playLesson(course, model, {
    onOutput: (out) => {
      if (!reached && when(out)) {
        reached = out;
        throw new Stop();
      }
    },
  }).catch((e) => {
    if (!(e instanceof Stop)) throw e;
  });
  if (!reached) throw new Error('never reached');
  return { model, out: reached };
}
const waitingAt = (stepId: string) => (out: RunnerOutput) => out.stepId === stepId && out.next.kind === 'wait';
const cardId = (model: TableModel, ref: { seat: 0 | 1; name: string }) => findCard(model.snapshot(), ref)!.id;
const zoneOf = (model: TableModel, ref: { seat: 0 | 1; name: string }) => findCard(model.snapshot(), ref)!.zone;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('lesson script version', () => {
  const edited = (change: (lesson: Lesson) => void): Lesson => {
    const copy = JSON.parse(JSON.stringify(course)) as Lesson;
    change(copy);
    return copy;
  };

  it('is the same for the same script', () => {
    expect(lessonScriptVersion(course)).toBe(lessonScriptVersion(edited(() => {})));
    expect(lessonScriptVersion(course)).toBe(lessonScriptVersion(course));
  });

  it('changes when a step is added, removed, reworded or renamed', () => {
    const versions = [
      course,
      edited((l) => { l.steps.splice(1, 0, { id: 'extra', kind: 'say', bubbles: [{ text: 'One more thing.', mood: 'happy' }] }); }),
      edited((l) => { l.steps.splice(0, 1); }),
      edited((l) => { (l.steps[0] as { bubbles: Array<{ text: string }> }).bubbles[0].text = 'Hello there.'; }),
      edited((l) => { l.steps[1].id = 'place-hero'; }),
    ].map(lessonScriptVersion);
    expect(new Set(versions).size).toBe(versions.length);
  });

  it('changes when a deck or a hand size changes', () => {
    const versions = [
      course,
      edited((l) => { l.seats[0].deck.reverse(); }),
      edited((l) => { l.seats[1].handSize = 8; }),
    ].map(lessonScriptVersion);
    expect(new Set(versions).size).toBe(versions.length);
  });
});

describe('a saved position', () => {
  it('names the lesson, the game and the script, and holds the runner\'s place', async () => {
    const { out } = await reach(waitingAt('place'));
    const saved = toSavedPosition(course, game, out.progress, 1234);
    expect(saved).toMatchObject({
      v: 2, lessonId: 'course', code: 'ABC234', gameId: '77', script: lessonScriptVersion(course),
      stepIndex: 1, bubbleIndex: 0, actionIndex: 0, complete: false, savedAt: 1234, routes: {},
    });
    expect(saved.baseline).toEqual(out.progress.baseline);
    expect(parseSavedPosition(JSON.stringify(saved))).toEqual(saved);
  });

  it('is the same place whenever it was saved', async () => {
    const { out } = await reach(waitingAt('place'));
    expect(samePosition(toSavedPosition(course, game, out.progress, 1), toSavedPosition(course, game, out.progress, 2))).toBe(true);
    expect(samePosition(toSavedPosition(course, game, out.progress, 1), toSavedPosition(course, game, startProgress(), 1))).toBe(false);
  });

  it('reads back as nothing when it is not a whole position', () => {
    const good = toSavedPosition(course, game, startProgress(), 1);
    const { routes: _routes, ...noRoutes } = good;
    for (const raw of [null, undefined, '', 'not json', '42', 'null', '[]', JSON.stringify({ ...good, v: 3 }),
      JSON.stringify({ ...good, stepIndex: -1 }), JSON.stringify({ ...good, stepIndex: 1.5 }),
      JSON.stringify({ ...good, gameId: 77 }), JSON.stringify({ ...good, code: '../admin' }),
      JSON.stringify({ ...good, complete: 'no' }),
      // A v2 position must say which routes it took.
      JSON.stringify(noRoutes), JSON.stringify({ ...good, routes: null }), JSON.stringify({ ...good, routes: ['eli'] }),
      JSON.stringify({ ...good, routes: { which: 7 } }),
      // A rewind baseline that does not read back whole leaves a rewind with nothing to put back.
      JSON.stringify({ ...good, rewindBaselines: null }), JSON.stringify({ ...good, rewindBaselines: [] }),
      JSON.stringify({ ...good, rewindBaselines: { enhance: { 12: { zone: 'hand', ownerSeat: 3, posX: null, posY: null } } } }),
      JSON.stringify({ ...good, rewindBaselines: { enhance: 'hand' } })]) {
      expect(parseSavedPosition(raw), String(raw)).toBeNull();
    }
  });

  it('drops a baseline that does not read back whole, and keeps the rest', () => {
    const good = toSavedPosition(course, game, startProgress(), 1);
    const parsed = parseSavedPosition(JSON.stringify({ ...good, baseline: { 12: { zone: 'hand', ownerSeat: 3, posX: null, posY: null } } }));
    expect(parsed).toEqual({ ...good, baseline: null });
  });

  it('a v2 position round-trips routes', () => {
    // The course with a branch after `place`: route `kept` has a line of its own.
    const routed: Lesson = {
      ...course,
      steps: [
        ...course.steps.slice(0, 2),
        { id: 'which', kind: 'branch', routes: [{ id: 'kept', when: { type: 'cardInZone', card: hero, zone: 'territory', seat: 0 } }] },
        { id: 'kept-line', kind: 'say', route: { branch: 'which', id: 'kept' }, bubbles: [{ text: 'Kept.', mood: 'happy' }] },
        ...course.steps.slice(2),
      ],
    };
    const inRoute = { ...startProgress(), stepIndex: 3, routes: { which: 'kept' } };
    const saved = toSavedPosition(routed, game, inRoute, 1);
    expect(saved).toMatchObject({ v: 2, stepIndex: 3, routes: { which: 'kept' } });
    const parsed = parseSavedPosition(JSON.stringify(saved));
    expect(parsed).toEqual(saved);
    expect(resumeProgress(routed, game, parsed)).toMatchObject({ stepIndex: 3, routes: { which: 'kept' } });
    // Past the route, the routes taken come back too.
    const later = toSavedPosition(routed, game, { ...inRoute, stepIndex: 4 }, 1);
    expect(resumeProgress(routed, game, parseSavedPosition(JSON.stringify(later)))).toMatchObject({ stepIndex: 4, routes: { which: 'kept' } });
    // A step of a route the saved routes did not take does not fit the script.
    expect(resumeProgress(routed, game, { ...saved, routes: { which: 'main' } })).toBeNull();
    expect(resumeProgress(routed, game, { ...saved, routes: {} })).toBeNull();
  });

  it('a v1 position parses with routes {}', () => {
    const { routes: _routes, rewindBaselines: _rewindBaselines, ...rest } = toSavedPosition(course, game, { ...startProgress(), stepIndex: 1 }, 1);
    const v1 = JSON.stringify({ ...rest, v: 1 });
    expect(parseSavedPosition(v1)).toEqual({ ...rest, v: 2, routes: {}, rewindBaselines: {} });
    expect(resumeProgress(course, game, parseSavedPosition(v1))).toMatchObject({ stepIndex: 1, routes: {}, rewindBaselines: {} });
  });

  it('a v2 position round-trips rewind baselines, and one saved without them has none', () => {
    const baseline = { 12: { zone: 'battle', ownerSeat: 0 as const, posX: 0.6, posY: 0.2 }, 13: { zone: 'hand', ownerSeat: 1 as const, posX: null, posY: null } };
    const withRewind = toSavedPosition(course, game, { ...startProgress(), stepIndex: 1, rewindBaselines: { place: baseline } }, 1);
    expect(withRewind.rewindBaselines).toEqual({ place: baseline });
    const parsed = parseSavedPosition(JSON.stringify(withRewind));
    expect(parsed).toEqual(withRewind);
    // Kept on every kind of step: a rewind may come several steps later.
    expect(resumeProgress(course, game, parsed)).toMatchObject({ stepIndex: 1, rewindBaselines: { place: baseline } });
    const atOpponent = toSavedPosition(course, game, { ...startProgress(), stepIndex: 3, rewindBaselines: { place: baseline } }, 1);
    expect(resumeProgress(course, game, parseSavedPosition(JSON.stringify(atOpponent)))).toMatchObject({ stepIndex: 3, baseline: null, rewindBaselines: { place: baseline } });

    // Saved before rewinds were: none.
    const { rewindBaselines: _rewindBaselines, ...older } = withRewind;
    expect(parseSavedPosition(JSON.stringify(older))).toEqual({ ...withRewind, rewindBaselines: {} });
  });

  it('is only used for the lesson, the game and the script it was saved under', async () => {
    const { out } = await reach(waitingAt('place'));
    const saved = toSavedPosition(course, game, out.progress, 1);
    expect(resumeProgress(course, game, saved)).not.toBeNull();
    expect(resumeProgress(course, game, null)).toBeNull();
    expect(resumeProgress(course, { ...game, gameId: '78' }, saved)).toBeNull();
    expect(resumeProgress(course, { ...game, code: 'XYZ789' }, saved)).toBeNull();
    expect(resumeProgress({ ...course, id: 'other' }, game, saved)).toBeNull();
    // The script has changed since: the same step index would now be another step.
    const rewritten: Lesson = { ...course, steps: [course.steps[0], ...course.steps] };
    expect(resumeProgress(rewritten, game, saved)).toBeNull();
  });

  it('is refused when it does not fit the script', () => {
    const at = (more: Partial<LessonProgress>) => toSavedPosition(course, game, { ...startProgress(), ...more }, 1);
    expect(resumeProgress(course, game, at({ stepIndex: 99 }))).toBeNull();
    expect(resumeProgress(course, game, at({ stepIndex: 0, bubbleIndex: 2 }))).toBeNull();
    expect(resumeProgress(course, game, at({ stepIndex: 3, actionIndex: 3 }))).toBeNull();
    expect(resumeProgress(course, game, at({ stepIndex: 3, actionIndex: 2 }))).not.toBeNull();
  });

  it('does not carry over a call in flight, a "not that one" count or a stopped lesson', async () => {
    const { out } = await reach(waitingAt('place'));
    const messy = failLesson(noteMiss({ ...out.progress, actionSent: true }), { action: 'attack', reducer: 'enterBattle', message: 'no' });
    expect(reload(course, messy)).toEqual({ ...out.progress, actionSent: false, missCount: 0, failure: null });
  });
});

describe('picking a lesson up after a reload', () => {
  it('a say step: the same bubble, and nothing put right', async () => {
    const { model, out } = await reach(waitingAt('hello'));
    const second = runLesson(course, nextBubble(course, out.progress), model.snapshot());
    expect(second.tutor!.text).toBe('This is Samson.');

    const after = runLesson(course, reload(course, second.progress), model.snapshot());
    expect(after).toMatchObject({ status: 'say', stepId: 'hello', next: { kind: 'wait' }, thinking: false });
    expect(after.tutor).toEqual(second.tutor);
  });

  it('a do step before the learner\'s move: the step\'s own line, the gate open, no "not that one"', async () => {
    const { model, out } = await reach(waitingAt('place'));
    // The learner had tried the wrong thing twice before reloading.
    const missed = runLesson(course, noteMiss(noteMiss(out.progress)), model.snapshot());
    expect(missed.tutor!.text).toBe('Samson.');

    const after = runLesson(course, reload(course, missed.progress), model.snapshot());
    expect(after).toMatchObject({ status: 'do', stepId: 'place', next: { kind: 'wait' } });
    expect(after.tutor!.text).toBe('Put Samson in your territory.');
    expect(after.progress.missCount).toBe(0);
    expect(after.gate.moves).toEqual([{ cardId: cardId(model, hero), cardName: 'Samson', to: [{ zone: 'territory', seat: 0 }] }]);
  });

  it('a do step after the move landed but before the runner saw it: moves on, with nothing put back', async () => {
    const { model, out } = await reach(waitingAt('place'));
    await model.moveCard(cardId(model, hero), 'territory', '0.3', '0.4', 0);

    const after = runLesson(course, reload(course, out.progress), model.snapshot());
    expect(after).toMatchObject({ status: 'do', stepId: 'end', next: { kind: 'wait' } });
    expect(after.tutor!.text).toBe('End your turn.');
    expect(after.progress.missCount).toBe(0);
    expect(zoneOf(model, hero)).toBe('territory');
  });

  it('still puts back a card that really was off-script when the page was reloaded', async () => {
    const { model, out } = await reach(waitingAt('place'));
    await model.moveCard(cardId(model, hero), 'discard', '', '', 0);
    const after = runLesson(course, reload(course, out.progress), model.snapshot());
    expect(after.next).toMatchObject({ kind: 'repair', repairs: [{ type: 'returnCard', cardId: cardId(model, hero), toZone: 'hand' }] });
  });

  describe('an opponent step', () => {
    /** At `opp`, with its phase set and its first action handed out but not yet carried out. */
    async function firstActionHandedOut() {
      const { model, out } = await reach((o) => o.stepId === 'opp' && o.next.kind === 'opponent');
      expect(out.next).toMatchObject({ kind: 'opponent', action: { type: 'playToTerritory' }, first: true });
      expect(out.progress).toMatchObject({ actionIndex: 0, actionSent: true });
      return { model, out };
    }

    it('before its first action reached the server: thinks again and sends it again', async () => {
      const { model, out } = await firstActionHandedOut();
      const after = runLesson(course, reload(course, out.progress), model.snapshot());
      expect(after).toMatchObject({ status: 'opponent', stepId: 'opp', thinking: true, tutor: null });
      expect(after.next).toEqual(out.next);
    });

    it('after its first action landed but before the runner saw it: says the line and goes on to the second', async () => {
      const { model, out } = await firstActionHandedOut();
      await runOpponentAction({ type: 'playToTerritory', cardId: cardId(model, asahel), seat: 1 }, model);

      const after = runLesson(course, reload(course, out.progress), model.snapshot());
      expect(after.tutor!.text).toBe('Asahel attacks.');
      expect(after.thinking).toBe(true);
      expect(after.next).toMatchObject({ kind: 'opponent', action: { type: 'attack' }, first: false });
    });

    it('with every action already on the table: does not play the first one again', async () => {
      const { model, out } = await firstActionHandedOut();
      await runOpponentAction({ type: 'playToTerritory', cardId: cardId(model, asahel), seat: 1 }, model);
      const sawFirst = runLesson(course, out.progress, model.snapshot());
      expect(sawFirst.progress.actionIndex).toBe(1);
      await runOpponentAction({ type: 'attack', cardId: cardId(model, asahel) }, model);
      expect(zoneOf(model, asahel)).toBe('battle');

      const after = runLesson(course, reload(course, sawFirst.progress), model.snapshot());
      expect(after).toMatchObject({ status: 'opponent', stepId: 'opp', thinking: false, next: { kind: 'linger' } });
      expect(after.tutor!.text).toBe('Asahel attacks.');

      // Why the count is saved: started again from its first action, the step
      // would take Asahel out of the battle and back to territory.
      const fromTheTop = runLesson(course, { ...reload(course, sawFirst.progress), actionIndex: 0 }, model.snapshot());
      expect(fromTheTop.next).toMatchObject({ kind: 'opponent', action: { type: 'playToTerritory' } });
    });

    it('while its line was having its reading time: shows the line again, then moves on', async () => {
      const { model, out } = await reach((o) => o.stepId === 'opp' && o.next.kind === 'linger');
      const after = runLesson(course, reload(course, out.progress), model.snapshot());
      expect(after).toMatchObject({ status: 'opponent', stepId: 'opp', thinking: false, next: { kind: 'linger' } });
      expect(after.tutor!.text).toBe('Asahel attacks.');
      expect(runLesson(course, finishOpponentStep(course, after.progress), model.snapshot()).stepId).toBe('in-battle');
    });

    it('does not go back and set the step\'s phase when its action has already moved the turn on', async () => {
      const { model, out } = await reach((o) => o.stepId === 'opp-ends' && o.next.kind === 'opponent');
      expect(model.snapshot()).toMatchObject({ turnSeat: 1, phase: 'battle', battleState: 'active' });
      await model.endTurn();
      expect(model.snapshot()).toMatchObject({ turnSeat: 0, phase: 'draw', battleState: '' });

      const after = runLesson(course, reload(course, out.progress), model.snapshot());
      expect(after.next).toEqual({ kind: 'linger' });
      expect(after.tutor!.text).toBe('They give up.');
    });
  });

  it('during a battle: the battle is still there and nothing is sent home', async () => {
    const { model, out } = await reach(waitingAt('in-battle'));
    expect(model.snapshot().battleState).toBe('active');
    const after = runLesson(course, reload(course, out.progress), model.snapshot());
    expect(after).toMatchObject({ status: 'say', stepId: 'in-battle', next: { kind: 'wait' } });
    expect(after.tutor!.text).toBe('A battle is on.');
    expect(zoneOf(model, asahel)).toBe('battle');
  });

  it('on the completion screen: still complete', async () => {
    const model = createTableModel(course);
    const { out } = await playLesson(course, model);
    expect(out.status).toBe('complete');
    expect(toSavedPosition(course, game, out.progress, 1).complete).toBe(true);
    const after = runLesson(course, reload(course, out.progress), model.snapshot());
    expect(after).toMatchObject({ status: 'complete', stepId: 'done' });
  });
});

/**
 * Plays a lesson with the page reloaded after every single answer the runner
 * gives. With `loseCalls`, each scripted call is also lost the first time it
 * is handed out, as when the reload beats it to the server.
 */
async function playWithReloads(lesson: Lesson, loseCalls: boolean) {
  const model = createTableModel(lesson);
  const trace: RunnerOutput[] = [];
  const lost = new Set<string>();
  let progress = startProgress();
  for (let i = 0; i < 5000; i++) {
    const out = runLesson(lesson, progress, model.snapshot());
    trace.push(out);
    if (out.status === 'complete' || out.status === 'stopped') return { out, trace, model };
    progress = reload(lesson, out.progress);

    const next = out.next;
    if (next.kind === 'opponent' || next.kind === 'setPhase') {
      const call = `${out.stepId}:${out.progress.actionIndex}:${next.kind}`;
      if (loseCalls && !lost.has(call)) {
        lost.add(call);
        continue;
      }
      expect(await runOpponentAction(next.action, model)).toEqual({ status: 'done' });
    } else if (next.kind === 'repair') {
      expect(await runRepairs(next.repairs, model)).toEqual({ status: 'done' });
    } else if (next.kind === 'linger') {
      progress = finishOpponentStep(lesson, progress);
    } else if (out.tutor?.showNext) {
      progress = nextBubble(lesson, progress);
    } else if (out.status === 'do') {
      await learnerActs(model, out.gate);
    } else {
      throw new Error(`waiting on nothing at ${out.stepId}`);
    }
  }
  throw new Error('the lesson did not finish');
}

describe('a reload at every point of a whole lesson', () => {
  const inOrder = (trace: RunnerOutput[]) => trace.map((t) => t.stepId).filter((id, i, all) => id !== all[i - 1]);

  it.each([
    ['the short course', course],
    ['the first-battle lesson as it is written today', firstBattleLesson],
  ])('%s: still reaches the end, with every step in order and nothing treated as a mistake', async (_name, lesson) => {
    for (const loseCalls of [false, true]) {
      const { out, trace } = await playWithReloads(lesson, loseCalls);
      expect(out.status).toBe('complete');
      expect(inOrder(trace)).toEqual(lesson.steps.map((s) => s.id));
      expect(trace.filter((t) => t.next.kind === 'repair')).toEqual([]);
      expect(trace.filter((t) => t.progress.missCount > 0)).toEqual([]);
    }
  });
});

describe('what /learn offers', () => {
  const saved = toSavedPosition(course, game, { ...startProgress(), stepIndex: 2 }, 10_000);

  it('offers to continue an unfinished lesson that was saved a short while ago', () => {
    expect(canOfferContinue(saved, 'course', 10_000 + 60_000)).toBe(true);
  });

  it('does not offer a finished one, an old one, another lesson\'s, or nothing', () => {
    expect(canOfferContinue({ ...saved, complete: true }, 'course', 10_001)).toBe(false);
    expect(canOfferContinue(saved, 'course', 10_000 + CONTINUE_OFFER_MS)).toBe(false);
    expect(canOfferContinue(saved, 'first-battle', 10_001)).toBe(false);
    expect(canOfferContinue(null, 'course', 10_001)).toBe(false);
  });
});

describe('where the position is kept', () => {
  function stubStorage() {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      setItem: (k: string, v: string) => store.set(k, v),
      getItem: (k: string) => store.get(k) ?? null,
      removeItem: (k: string) => store.delete(k),
    });
    return store;
  }
  const at = (stepIndex: number, gameId: string) =>
    toSavedPosition(course, { code: 'ABC234', gameId }, { ...startProgress(), stepIndex }, 1);

  it('is one entry per lesson, beside the "done" mark', () => {
    const store = stubStorage();
    expect(positionKey('course')).toBe('learn:course:position');
    expect(readSavedPosition('course')).toBeNull();
    writeSavedPosition(at(2, '501'));
    expect([...store.keys()]).toEqual(['learn:course:position']);
    expect(readSavedPosition('course')).toEqual(at(2, '501'));
    clearSavedPosition('course');
    expect(readSavedPosition('course')).toBeNull();
  });

  it('carries on when storage is blocked', () => {
    vi.stubGlobal('localStorage', {
      setItem: () => { throw new Error('blocked'); },
      getItem: () => { throw new Error('blocked'); },
      removeItem: () => { throw new Error('blocked'); },
    });
    expect(() => writeSavedPosition(at(2, '502'))).not.toThrow();
    expect(readSavedPosition('course')).toBeNull();
    expect(() => clearSavedPosition('course')).not.toThrow();
    expect(() => forgetLessonGame('course', '502')).not.toThrow();
  });

  it('saves nothing more for a game whose lesson has been ended', () => {
    stubStorage();
    writeSavedPosition(at(2, '503'));
    forgetLessonGame('course', '503');
    expect(readSavedPosition('course')).toBeNull();
    // The runner was still winding down.
    writeSavedPosition(at(3, '503'));
    expect(readSavedPosition('course')).toBeNull();
    // The next lesson, on a new game, is saved as usual.
    writeSavedPosition(at(0, '504'));
    expect(readSavedPosition('course')).toEqual(at(0, '504'));
  });

  it('does not drop the position of a newer game when an older one is ended', () => {
    stubStorage();
    writeSavedPosition(at(4, '506'));
    forgetLessonGame('course', '505');
    expect(readSavedPosition('course')).toEqual(at(4, '506'));
  });
});
