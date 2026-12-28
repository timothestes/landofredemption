// Plays every lesson and checks its battles against the AI opponent's rules
// (runner/__tests__/rulesCheck.ts).

import { describe, expect, it } from 'vitest';
import { playLesson } from '../../runner/__tests__/playLesson';
import { withRulesCheck } from '../../runner/__tests__/rulesCheck';
import { createTableModel } from '../../runner/tableModel';
import { pickingYourFightLesson } from '../pickingYourFight/lesson';
import { LESSONS } from '../registry';
import type { Lesson, OpponentAction } from '../types';

async function battlesOf(lesson: Lesson) {
  const model = createTableModel(lesson);
  const rules = withRulesCheck(model);
  await playLesson(lesson, model, { onOutput: rules.see });
  return rules.battles;
}

/**
 * How many of each lesson's battles the rules can play, on the route the test
 * learner takes. The rest use a card whose ability is not in
 * lib/battleRules/abilities.ts yet. Raise a number when you add one.
 */
const CHECKED: Record<string, string> = {
  'first-battle': '4 of 5',
  'band-and-negate': '3 of 6',
  'interrupt-and-prevent': '0 of 7',
  dominants: '1 of 5',
  'lost-souls': '0 of 5',
  protect: '1 of 5',
  fortresses: '0 of 4',
  'picking-your-fight': '5 of 5',
  'first-strike-and-paralyze': '0 of 2',
};

describe('lesson battles, by the rules', () => {
  it.each(LESSONS.map((e) => [e.lesson.id, e.lesson] as const))('%s', async (id, lesson) => {
    const battles = await battlesOf(lesson);
    expect(battles.filter((b) => b.result === 'illegal')).toEqual([]);
    expect(`${battles.filter((b) => b.result === 'legal').length} of ${battles.length}`).toBe(CHECKED[id]);
  });

  /** Lesson 8 with one step's actions rewritten. */
  const withActions = (stepId: string, change: (actions: OpponentAction[]) => OpponentAction[]): Lesson => ({
    ...pickingYourFightLesson,
    steps: pickingYourFightLesson.steps.map((s) => (s.id === stepId && s.kind === 'opponent' ? { ...s, actions: change(s.actions) } : s)),
  });

  it('catches a script that lets a beaten character live', async () => {
    const battles = await battlesOf(withActions('t1-soul', (actions) => actions.filter((a) => a.type !== 'discard')));
    expect(battles[0]).toMatchObject({ result: 'illegal' });
    expect(battles[0].why[0]).toContain('Philistine Charioteers: territory');
  });

  it('catches a script that forgets what a card costs', async () => {
    // Egyptian Spears withdraws Caleb without the top card of a deck going.
    const steps = pickingYourFightLesson.steps.filter((s) => s.id !== 't2-spears-cost');
    const model = createTableModel(pickingYourFightLesson);
    const rules = withRulesCheck(model);
    await playLesson({ ...pickingYourFightLesson, steps }, model, { onOutput: rules.see }).catch(() => {});
    expect(rules.battles[1]).toMatchObject({ step: 't2-attack', result: 'illegal' });
  });
});
