import { describe, expect, it } from 'vitest';
import { lessonLineCounts } from '@/app/learn/lessons/lineEdits';
import { LESSONS } from '@/app/learn/lessons/registry';
import type { Lesson } from '@/app/learn/lessons/types';
import { lessonFlow, type FlowRow } from '../lessonFlow';

const stepRows = (rows: FlowRow[]) => rows.filter((r): r is Extract<FlowRow, { kind: 'step' }> => r.kind === 'step');

/** A route heading is right above its steps (or a nested heading), and every step on a route sits under its own route's heading. */
function expectHeadingsOverSteps(lesson: Lesson) {
  const { rows } = lessonFlow(lesson);
  rows.forEach((row, i) => {
    if (row.kind !== 'route') return;
    const next = rows[i + 1];
    expect(next.kind === 'step' || next.kind === 'route', `${row.branch}/${row.route}`).toBe(true);
    expect(next.depth).toBe(row.depth + 1);
    expect(row.when, `${row.branch}/${row.route}`).not.toBe('');
  });
  const byId = new Map(lesson.steps.map((s) => [s.id, s]));
  const heading: Array<Extract<FlowRow, { kind: 'route' }>> = [];
  for (const row of rows) {
    if (row.kind === 'route') heading[row.depth] = row;
    if (row.kind !== 'step' || row.depth === 0) continue;
    const route = byId.get(row.stepId)!.route!;
    expect(heading[row.depth - 1], row.stepId).toMatchObject({ branch: route.branch, route: route.id });
  }
}

/** Every step named "tN-…" sits under a "Turn N" divider. */
function expectTurnsAsNamed(lesson: Lesson) {
  let turn = 0;
  for (const row of lessonFlow(lesson).rows) {
    if (row.kind === 'turn') turn = row.number;
    const named = row.kind === 'step' && /^t(\d+)-/.exec(row.stepId);
    if (named) expect(turn, row.kind === 'step' ? row.stepId : '').toBe(Number(named[1]));
  }
}
const fortresses = LESSONS.find((e) => e.lesson.id === 'fortresses')!.lesson;

describe('lessonFlow', () => {
  for (const { lesson } of LESSONS) {
    it(`${lesson.id}: shows every step once, in script order, and every line`, () => {
      const flow = lessonFlow(lesson);
      expect(stepRows(flow.rows).map((r) => r.stepId)).toEqual(lesson.steps.map((s) => s.id));
      const shown = new Set([...stepRows(flow.rows).flatMap((r) => r.lines), ...flow.lessonWide].map((l) => l.text));
      expect([...lessonLineCounts(lesson).keys()].filter((t) => !shown.has(t))).toEqual([]);
      for (const text of shown) expect(flow.uses[text], text).toBeGreaterThan(0);
    });

    it(`${lesson.id}: puts a route's heading before its steps, one in from them, wherever they start again`, () => {
      expectHeadingsOverSteps(lesson);
    });

    it(`${lesson.id}: numbers the turns as the step names do (t3-… is turn 3)`, () => {
      expectTurnsAsNamed(lesson);
    });
  }

  describe('turns along routes (made-up lessons; step names say the turn each step is on)', () => {
    const route = (id: string) => ({ branch: 'x', id });
    const say = (id: string, r?: string) => ({ kind: 'say', id, bubbles: [{ text: `line ${id}`, mood: 'happy' }], ...(r ? { route: route(r) } : {}) });
    const endTurn = (id: string, r?: string) => ({
      kind: 'do', id, bubble: { text: `end ${id}`, mood: 'happy' }, allow: {}, expect: [{ type: 'turn', seat: 1 }], notThatOne: [], ...(r ? { route: route(r) } : {}),
    });
    const theyEnd = (id: string, r?: string) => ({ kind: 'opponent', id, actions: [{ type: 'endTurn' }], ...(r ? { route: route(r) } : {}) });
    const branch = { kind: 'branch', id: 'x', routes: [{ id: 'a', when: { type: 'anyOf', of: [] } }, { id: 'b', when: { type: 'anyOf', of: [] } }] };
    const made = (steps: unknown[]) => ({ id: 'made-up', learnerSeat: 0, firstSeat: 0, stopped: { text: 'Stopped.', mood: 'sad' }, steps }) as unknown as Lesson;

    it('carries on counting when routes start again turns later', () => {
      const lesson = made([branch, say('t1-a', 'a'), say('t1-b', 'b'), endTurn('t1-end'), theyEnd('t2-end'), say('t3-a', 'a'), say('t3-b', 'b'), endTurn('t3-end'), say('t4-after')]);
      expectTurnsAsNamed(lesson);
      expectHeadingsOverSteps(lesson);
    });

    it('shows the turn again when a route starts on an earlier turn than its sibling ended', () => {
      const lesson = made([branch, endTurn('t1-a-end', 'a'), say('t2-a', 'a'), say('t1-b', 'b'), endTurn('t1-b-end', 'b'), say('t2-after')]);
      expectTurnsAsNamed(lesson);
      const flow = lessonFlow(lesson);
      const b = flow.rows.findIndex((r) => r.kind === 'step' && r.stepId === 't1-b');
      expect(flow.rows[b - 2]).toMatchObject({ kind: 'turn', number: 1, to: 'learner' });
      expect(flow.rows[b - 1]).toMatchObject({ kind: 'route', route: 'b' });
      expectHeadingsOverSteps(lesson);
    });
  });

  it('says again which route a step is on when it comes after another route (lesson 7, turn 3)', () => {
    const { rows } = lessonFlow(fortresses);
    // After the Staff's line, the Stones route is named again, then who carried them.
    const at = rows.findIndex((r) => r.kind === 'step' && r.stepId === 't3-stones-kept-joab');
    expect(rows[at - 2]).toMatchObject({ kind: 'route', branch: 't3-pick', route: 'stones', continued: true });
    expect(rows[at - 1]).toMatchObject({ kind: 'route', branch: 't3-carrier', route: 'joab' });
  });

  it('opens with the first turn', () => {
    expect(lessonFlow(fortresses).rows[0]).toEqual({ kind: 'turn', depth: 0, to: 'learner', number: 1 });
  });

  it('hands the turn over after an End Turn step and after the opponent ends its turn', () => {
    const turns = lessonFlow(LESSONS[0].lesson).rows.filter((r) => r.kind === 'turn');
    expect(turns.some((r) => r.kind === 'turn' && r.to === 'opponent')).toBe(true);
    expect(turns.some((r) => r.kind === 'turn' && r.to === 'learner')).toBe(true);
  });

  it('nests a route inside the route that picks it (lesson 7, turn 4)', () => {
    const { rows } = lessonFlow(fortresses);
    const inner = rows.find((r) => r.kind === 'route' && r.branch === 't4-block');
    expect(inner?.depth).toBeGreaterThanOrEqual(1);
  });

  it('says what a step waits for and what the opponent does, in plain words', () => {
    const steps = stepRows(lessonFlow(fortresses).rows);
    const blocker = steps.find((r) => r.stepId === 't2-blocker')!;
    expect(blocker.facts[0]).toMatch(/^Waits for: your Prison Keepers is in battle, your Herod Archelaus is in battle or a soul has to be chosen$/);
    expect(blocker.lines.map((l) => l.label)).toEqual(expect.arrayContaining(['Asks', 'If they try your Joab']));
    expect(steps.some((r) => r.facts.some((f) => /^Opponent: attacks with their Moses/.test(f)))).toBe(true);
  });

  it('says the opponent gives up its soul, to your Land of Redemption', () => {
    const soul = stepRows(lessonFlow(fortresses).rows).find((r) => r.stepId === 't1-soul')!;
    expect(soul.facts.join(' ')).toMatch(/gives up their .+, which goes to your Land of Redemption/);
  });

  it('says a step with nothing to wait for waits for Next', () => {
    const reserve = stepRows(lessonFlow(fortresses).rows).find((r) => r.stepId === 't1-reserve')!;
    expect(reserve.facts[0]).toBe('Waits for: Next');
    expect(reserve.facts).not.toContain('Optional: Next carries on without it');
  });

  it('says "not" in words, and lists what a choice picks between', () => {
    const protect = LESSONS.find((e) => e.lesson.id === 'protect')!.lesson;
    const prep = stepRows(lessonFlow(protect).rows).find((r) => r.stepId === 't1-prep')!;
    expect(prep.facts).toEqual([
      'Picks the first route that holds, here and now:',
      "→ before-battle: if it isn't the Battle phase",
      '→ if none holds, carries straight on',
    ]);
  });

  it("gives a step's refusals its hint line, as the bubble shows them (lessonRunner's doBubble)", () => {
    const hinted = LESSONS.flatMap((e) => e.lesson.steps).filter((s) => s.kind === 'do' && s.bubble.hint && s.notThatOne.length > 0);
    expect(hinted.length).toBeGreaterThan(0);
    const all = LESSONS.flatMap((e) => stepRows(lessonFlow(e.lesson).rows));
    for (const s of hinted) {
      const row = all.find((r) => r.stepId === s.id)!;
      const wrong = row.lines.filter((l) => l.label.startsWith('Wrong move'));
      expect(wrong.every((l) => l.hint === (s.kind === 'do' ? s.bubble.hint : undefined)), s.id).toBe(true);
    }
  });

  it('labels the wrong-move lines in the order they are said', () => {
    const rows = stepRows(lessonFlow(fortresses).rows);
    const labels = rows.flatMap((r) => r.lines.map((l) => l.label)).filter((l) => l.startsWith('Wrong move'));
    expect(labels).toContain('Wrong move, 1st time (also his hint if they sit still)');
    expect(labels.some((l) => /^Wrong move, \d\w\w time, then from the 1st again$/.test(l))).toBe(true);
  });

  it('names the card each line shows', () => {
    const blocker = stepRows(lessonFlow(fortresses).rows).find((r) => r.stepId === 't2-blocker')!;
    expect(blocker.lines[0].shows).toBe('their Moses');
  });

  it('says which part of a card a close-up lights, and the card it shows (lesson 1)', () => {
    const readCard = stepRows(lessonFlow(LESSONS[0].lesson).rows).find((r) => r.stepId === 'read-card')!;
    expect(readCard.lines.slice(0, 6).map((l) => l.pointsAt)).toEqual([
      'all of your Tola, close up', 'the icon of your Tola, close up', 'the numbers of your Tola, close up',
      'the corner box of your Tola, close up', 'the special ability of your Tola, close up', 'the Bible verse of your Tola, close up',
    ]);
    expect(readCard.lines[0].shows).toBe('your Tola');
  });
});
