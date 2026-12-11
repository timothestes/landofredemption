import { describe, expect, it } from 'vitest';
import { lessonLineCounts } from '@/app/learn/lessons/lineEdits';
import { LESSONS } from '@/app/learn/lessons/registry';
import { lessonFlow, type FlowRow } from '../lessonFlow';

const stepRows = (rows: FlowRow[]) => rows.filter((r): r is Extract<FlowRow, { kind: 'step' }> => r.kind === 'step');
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

    it(`${lesson.id}: puts a route's heading just before its first step, one in from the steps`, () => {
      const { rows } = lessonFlow(lesson);
      rows.forEach((row, i) => {
        if (row.kind !== 'route') return;
        const next = rows[i + 1];
        expect(next.kind).toBe('step');
        expect(next.depth).toBe(row.depth + 1);
        expect(row.when, `${row.branch}/${row.route}`).not.toBe('');
      });
    });
  }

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
    expect(blocker.facts[0]).toMatch(/^Waits for: your Prison Keepers is in battle, your Herod Archelaus is in battle or a soul is to be chosen$/);
    expect(blocker.lines.map((l) => l.label)).toEqual(expect.arrayContaining(['Asks', 'If they try your Joab']));
    expect(steps.some((r) => r.facts.some((f) => /^Opponent: attacks with their Moses/.test(f)))).toBe(true);
  });

  it('names the card each line shows', () => {
    const blocker = stepRows(lessonFlow(fortresses).rows).find((r) => r.stepId === 't2-blocker')!;
    expect(blocker.lines[0].shows).toBe('their Moses');
  });
});
