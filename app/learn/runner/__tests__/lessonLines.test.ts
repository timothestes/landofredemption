import { describe, expect, it } from 'vitest';
import { LESSONS } from '../../lessons/registry';
import type { Lesson, Step, TableCard, TableSnapshot } from '../../lessons/types';
import { cheersAt, linesBefore, resolveLineTarget } from '../lessonLines';
import { failLesson, nextBubble, noteMiss, startProgress, type LessonProgress } from '../lessonRunner';

const samson = { seat: 0, name: 'Samson' } as const;
const goliath = { seat: 1, name: 'Goliath' } as const;

// One of every kind of step. Only the steps matter here: nothing is dealt.
const lesson: Lesson = {
  id: 'lines',
  learnerSeat: 0,
  firstSeat: 0,
  seats: [
    { displayName: 'You', deck: [], handSize: 0 },
    { displayName: 'Opponent', deck: [], handSize: 0 },
  ],
  stopped: { text: 'Stopped.', mood: 'sad' },
  steps: [
    {
      id: 'hello',
      kind: 'say',
      bubbles: [
        { text: 'Hello.', mood: 'happy' },
        { text: 'This is Samson.', mood: 'happy', pointAt: { kind: 'card', card: samson } },
        { text: 'This is your hand.', mood: 'happy', pointAt: { kind: 'zone', zone: 'hand', seat: 0 }, preview: samson },
      ],
    },
    {
      id: 'attack',
      kind: 'do',
      bubble: { text: 'Put Samson into battle.', mood: 'question', pointAt: { kind: 'card', card: samson } },
      allow: { moves: [{ card: samson, from: { zone: 'hand', seat: 0 }, to: { zone: 'battle', seat: 0 } }] },
      expect: [{ type: 'cardInBattle', card: samson, side: 0 }],
      notThatOne: ['Not that one.'],
    },
    { id: 'silent', kind: 'opponent', actions: [{ type: 'setPhase', phase: 'battle' }] },
    {
      id: 'block',
      kind: 'opponent',
      bubble: { text: 'They block with Goliath.', mood: 'surprised', preview: goliath },
      actions: [{ type: 'block', character: goliath }],
    },
    { id: 'after', kind: 'say', bubbles: [{ text: 'Now you are losing.', mood: 'sad', pointAt: { kind: 'battleTotals' } }] },
    { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [], note: '' },
  ],
};

const at = (stepIndex: number, bubbleIndex = 0): LessonProgress => ({ ...startProgress(), stepIndex, bubbleIndex });
const texts = (progress: LessonProgress) => linesBefore(lesson, progress).map((l) => l.text);

describe('linesBefore', () => {
  it('has nothing before the first line', () => {
    expect(linesBefore(lesson, startProgress())).toEqual([]);
  });

  it('lists the bubbles of the current say step that have been said, and not the one showing', () => {
    expect(texts(at(0, 1))).toEqual(['Hello.']);
    expect(texts(at(0, 2))).toEqual(['Hello.', 'This is Samson.']);
    // Next, as the runner moves on.
    expect(texts(nextBubble(lesson, startProgress()))).toEqual(['Hello.']);
  });

  it('lists every bubble of a finished say step; a do step\'s own line is the one showing', () => {
    expect(texts(at(1))).toEqual(['Hello.', 'This is Samson.', 'This is your hand.']);
    // A refused move changes what he says now, not what he said before.
    expect(texts(noteMiss(at(1)))).toEqual(['Hello.', 'This is Samson.', 'This is your hand.']);
  });

  it('adds a do step\'s instruction once the step is done, and skips an opponent step with no line', () => {
    const before = ['Hello.', 'This is Samson.', 'This is your hand.', 'Put Samson into battle.'];
    expect(texts(at(2))).toEqual(before);
    // On the opponent step with a line: that line is the one showing, or still to come.
    expect(texts(at(3))).toEqual(before);
    expect(texts(at(4))).toEqual([...before, 'They block with Goliath.']);
  });

  it('says which step each line belongs to, and what it pointed at and previewed', () => {
    const lines = linesBefore(lesson, at(4));
    expect(lines.map((l) => [l.stepIndex, l.stepId])).toEqual([
      [0, 'hello'], [0, 'hello'], [0, 'hello'], [1, 'attack'], [3, 'block'],
    ]);
    expect(lines[0]).toMatchObject({ mood: 'happy', pointAt: null, preview: null });
    // The card a line points at is the card it previews.
    expect(lines[1]).toMatchObject({ pointAt: { kind: 'card', card: samson }, preview: samson });
    // A line's own preview wins.
    expect(lines[2]).toMatchObject({ pointAt: { kind: 'zone', zone: 'hand', seat: 0 }, preview: samson });
    expect(lines[4]).toMatchObject({ mood: 'surprised', pointAt: null, preview: goliath });
  });

  it('is every line of the lesson at the completion screen, and past the end', () => {
    const all = ['Hello.', 'This is Samson.', 'This is your hand.', 'Put Samson into battle.', 'They block with Goliath.', 'Now you are losing.'];
    expect(texts(at(5))).toEqual(all);
    expect(texts(at(9))).toEqual(all);
  });

  it('is the same from a place alone: a stopped lesson, or a bubble index past the end', () => {
    expect(texts(failLesson(at(4), { action: 'endTurn', error: 'no' } as never))).toEqual(texts(at(4)));
    // The runner shows the last bubble for an index past the end, so that one is not "before".
    expect(texts(at(0, 7))).toEqual(['Hello.', 'This is Samson.']);
  });

  it('linesBefore follows the routes taken', () => {
    const routeA = { branch: 'which', id: 'a' };
    const routeB = { branch: 'which', id: 'b' };
    const inTerritory = { type: 'cardInZone', card: samson, zone: 'territory', seat: 0 } as const;
    const routed: Lesson = {
      ...lesson,
      steps: [
        {
          id: 'choose',
          kind: 'do',
          bubble: { text: 'Choose.', mood: 'question' },
          allow: {},
          expect: [inTerritory],
          notThatOne: [],
        },
        { id: 'which', kind: 'branch', routes: [{ id: 'a', when: inTerritory }, { id: 'b', when: { type: 'not', of: inTerritory } }] },
        { id: 'a-say', kind: 'say', route: routeA, bubbles: [{ text: 'A one.', mood: 'happy' }, { text: 'A two.', mood: 'happy' }] },
        { id: 'a-opp', kind: 'opponent', route: routeA, bubble: { text: 'A three.', mood: 'sad' }, actions: [] },
        { id: 'b-say', kind: 'say', route: routeB, bubbles: [{ text: 'B one.', mood: 'happy' }, { text: 'B two.', mood: 'happy' }] },
        { id: 'main', kind: 'say', bubbles: [{ text: 'Main.', mood: 'happy' }] },
        { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] },
      ],
    };
    const place = (id: string, routes: Record<string, string>, bubbleIndex = 0): LessonProgress =>
      ({ ...startProgress(), stepIndex: routed.steps.findIndex((s) => s.id === id), bubbleIndex, routes });
    const said = (id: string, routes: Record<string, string>, bubbleIndex = 0) =>
      linesBefore(routed, place(id, routes, bubbleIndex)).map((l) => l.text);

    // Inside a route: its own earlier lines, never another route's, even one that comes first.
    expect(said('a-opp', { which: 'a' })).toEqual(['Choose.', 'A one.', 'A two.']);
    expect(said('b-say', { which: 'b' }, 1)).toEqual(['Choose.', 'B one.']);
    // Back on the main script: the route taken, and nothing of the others.
    expect(said('main', { which: 'a' })).toEqual(['Choose.', 'A one.', 'A two.', 'A three.']);
    expect(said('main', { which: 'b' })).toEqual(['Choose.', 'B one.', 'B two.']);
    expect(said('main', { which: 'main' })).toEqual(['Choose.']);
    expect(said('done', { which: 'b' })).toEqual(['Choose.', 'B one.', 'B two.', 'Main.']);
    // Each line still names its own step.
    expect(linesBefore(routed, place('done', { which: 'b' })).map((l) => [l.stepIndex, l.stepId])).toEqual([
      [0, 'choose'], [4, 'b-say'], [4, 'b-say'], [5, 'main'],
    ]);
  });
});

// A turn's goal kept up through its phase steps, word for word (lesson 6's
// turns 3 and 5), then a choice whose line after it is a sad one.
const goal = { text: 'Rescue a soul.', mood: 'question' } as const;
const phaseStep = (id: string, phase: 'upkeep' | 'preparation'): Step =>
  ({ id, kind: 'do', bubble: goal, allow: {}, expect: [{ type: 'phase', phase }], notThatOne: ['Go on.'] });
const turns: Lesson = {
  ...lesson,
  steps: [
    { id: 'turn', kind: 'say', bubbles: [{ text: 'Your turn.', mood: 'happy' }] },
    phaseStep('upkeep', 'upkeep'),
    phaseStep('preparation', 'preparation'),
    {
      id: 'attack',
      kind: 'do',
      bubble: { ...goal, pointAt: { kind: 'card', card: samson } },
      allow: { moves: [{ card: samson, from: { zone: 'hand', seat: 0 }, to: { zone: 'battle', seat: 0 } }] },
      expect: [{ type: 'cardInBattle', card: samson, side: 0 }],
      notThatOne: ['Not that one.'],
    },
    { id: 'block', kind: 'opponent', bubble: { text: 'They block with Goliath.', mood: 'surprised' }, actions: [] },
    { id: 'pick', kind: 'do', bubble: { text: 'Pick one.', mood: 'question' }, allow: {}, expect: [], notThatOne: [] },
    { id: 'lost', kind: 'say', bubbles: [{ text: 'That one lost.', mood: 'sad' }, { text: 'Try the other.', mood: 'happy' }] },
    { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] },
  ],
};

describe('linesBefore, with a line said again', () => {
  const lines = (progress: LessonProgress) => linesBefore(turns, progress).map((l) => [l.stepId, l.text]);

  it('keeps a line said again word for word once, the last time it was said', () => {
    expect(lines(at(4))).toEqual([['turn', 'Your turn.'], ['attack', 'Rescue a soul.']]);
  });

  it('leaves it out while it is still the line showing, so Back goes to the line before it', () => {
    expect(lines(at(3))).toEqual([['turn', 'Your turn.']]);
    expect(lines(at(2))).toEqual([['turn', 'Your turn.']]);
    // A refusal is showing instead: the instruction is there to look back at.
    expect(lines(noteMiss(at(3)))).toEqual([['turn', 'Your turn.'], ['preparation', 'Rescue a soul.']]);
  });
});

describe('cheersAt', () => {
  // The fixture's line after the attack, as a happy one.
  const block = turns.steps[4];
  if (block.kind !== 'opponent' || !block.bubble) throw new Error('an opponent line');
  const happyAfter: Lesson = { ...turns, steps: turns.steps.map((s, i) => (i === 4 ? { ...block, bubble: { ...block.bubble!, mood: 'happy' } } : s)) };

  it('hops at the first line after the learner did what a do step asked', () => {
    expect(cheersAt(happyAfter, at(4))).toBe(true);
  });

  it('does not hop at a surprised line: the opponent acting on the learner', () => {
    expect(block.bubble.mood).toBe('surprised');
    expect(cheersAt(turns, at(4))).toBe(false);
  });

  it('does not hop at the same words as that step\'s own line', () => {
    expect(cheersAt(turns, at(2))).toBe(false);
    expect(cheersAt(turns, at(3))).toBe(false);
  });

  it('does not hop at a sad line, or after anything but a do step, or past the first bubble', () => {
    expect(cheersAt(turns, at(6))).toBe(false);
    expect(cheersAt(turns, at(1))).toBe(false);
    expect(cheersAt(turns, at(5))).toBe(false);
    // The second bubble is a happy one, but it is not the first line after the move.
    expect(cheersAt(turns, at(6, 1))).toBe(false);
  });
});

describe('cheersAt, over every lesson', () => {
  // Each step as the learner reaches it: on its own route, when it has one.
  const place = (l: Lesson, stepIndex: number): LessonProgress => {
    const route = l.steps[stepIndex].route;
    return { ...startProgress(), stepIndex, routes: route ? { [route.branch]: route.id } : {} };
  };
  const hops = (l: Lesson) => l.steps.flatMap((s, i) => (cheersAt(l, place(l, i)) ? [s.id] : []));
  /** The same lesson with every surprised line a happy one: where he would hop if a surprise were a joy. */
  const unsurprised = (l: Lesson): Lesson => {
    const calm = <B extends { mood: string }>(b: B): B => (b.mood === 'surprised' ? { ...b, mood: 'happy' } : b);
    return {
      ...l,
      steps: l.steps.map((s) =>
        s.kind === 'say' ? { ...s, bubbles: s.bubbles.map(calm) }
          : (s.kind === 'do' || s.kind === 'opponent' || s.kind === 'complete') && s.bubble ? { ...s, bubble: calm(s.bubble) }
          : s),
    };
  };
  const notAt = (l: Lesson) => {
    const now = new Set(hops(l));
    return hops(unsurprised(l)).filter((id) => !now.has(id));
  };

  // Lessons 1 to 5: skipping a surprised line stops a hop only where the
  // opponent does something to the learner, the step straight after the
  // learner's move.
  it('in lessons 1 to 5, stops a hop only at the opponent acting on the learner', () => {
    const changed = LESSONS.filter((e) => !['protect', 'fortresses', 'picking-your-fight', 'first-strike-and-paralyze', 'mass-banding'].includes(e.lesson.id)).map((e) => [e.lesson.id, notAt(e.lesson)] as const);
    for (const [id, steps] of changed) {
      const l = LESSONS.find((e) => e.lesson.id === id)!.lesson;
      for (const stepId of steps) expect(l.steps.find((s) => s.id === stepId)?.kind, `${id}: ${stepId}`).toBe('opponent');
    }
    // Each is a block of the learner's attack, or a card played against them.
    expect(Object.fromEntries(changed.filter(([, steps]) => steps.length > 0))).toEqual({
      'first-battle': ['opp-blocks', 'opp-blocks-2'],
      'band-and-negate': ['opp-blocks-negate', 'opp-band-blocks'],
      'interrupt-and-prevent': ['opp-blocks-1', 'opp-plays-spear', 'opp-blocks-3', 'opp-blocks-5'],
      dominants: ['opp-blocks-1', 'opp-blocks-3', 'opp-plays-martyr', 'opp-plays-parade'],
      'lost-souls': ['opp-blocks-5'],
    });
  });

  // Lesson 6: no hop on a route where the learner is losing (a block that
  // fails, no block, the trap), nor when the opponent blocks; the blocks
  // that hold still get one.
  it('in lesson 6, never hops on a losing route', () => {
    const protect = LESSONS.find((e) => e.lesson.id === 'protect')!.lesson;
    const losing: Record<string, string[]> = {
      't2-block': ['small', 'none'],
      't4-block': ['agrippa', 'big', 'small', 'none'],
      't3-order': ['royal-parade-first-joab', 'royal-parade-first-sibbechai'],
    };
    const onLosingRoute = protect.steps.filter((s) => s.route && losing[s.route.branch]?.includes(s.route.id)).map((s) => s.id);
    expect(onLosingRoute.length).toBeGreaterThan(20);
    const hopped = hops(protect);
    expect(hopped.filter((id) => onLosingRoute.includes(id))).toEqual([]);
    for (const id of ['t1-block', 't3-block', 't5-block']) expect(hopped, id).not.toContain(id);
    for (const id of ['t2-big-pass', 't4-archelaus-held']) expect(hopped, id).toContain(id);
  });
});

describe('resolveLineTarget', () => {
  const card = (id: string, name: string, homeSeat: 0 | 1): TableCard => ({
    id, name, homeSeat, ownerSeat: homeSeat, zone: 'hand', zoneIndex: 0, posX: null, posY: null,
    note: '', originZone: '', originPosX: null, originPosY: null,
  });
  const table: TableSnapshot = {
    cards: [card('7', 'Samson', 0), card('9', 'Goliath', 1)],
    turnSeat: 0,
    phase: 'draw',
    battleState: '',
    battleCardRelW: 0,
    battleCardRelH: 0,
  };

  it('finds a card by the seat it was dealt to and its name', () => {
    expect(resolveLineTarget({ kind: 'card', card: samson }, table)).toEqual({ kind: 'card', cardId: '7', card: samson });
    expect(resolveLineTarget({ kind: 'card', card: { seat: 1, name: 'Samson' } }, table)).toBeNull();
  });

  it('keeps the ones of several cards that are on the table', () => {
    const missing = { seat: 0, name: 'Gideon' } as const;
    expect(resolveLineTarget({ kind: 'cards', cards: [samson, missing, goliath] }, table)).toEqual({ kind: 'cards', cardIds: ['7', '9'] });
    expect(resolveLineTarget({ kind: 'cards', cards: [missing] }, table)).toBeNull();
  });

  it('passes a zone, a control and the battle\'s own marks straight through', () => {
    expect(resolveLineTarget({ kind: 'zone', zone: 'hand', seat: 0 }, table)).toEqual({ kind: 'zone', zone: 'hand', seat: 0 });
    expect(resolveLineTarget({ kind: 'control', control: 'end-turn' }, table)).toEqual({ kind: 'control', control: 'end-turn' });
    expect(resolveLineTarget({ kind: 'battleTotals' }, table)).toEqual({ kind: 'battleTotals' });
    expect(resolveLineTarget({ kind: 'battleBanner' }, table)).toEqual({ kind: 'battleBanner' });
    expect(resolveLineTarget(null, table)).toBeNull();
  });
});
