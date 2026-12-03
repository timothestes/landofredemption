// Which step comes next, and which came before. A lesson is one ordered list
// of steps, but the steps of a route a branch did not take are not part of
// the learner's lesson: everything that walks the steps goes through here.
// Pure, and reads only the lesson.

import type { Lesson, Step } from '../lessons/types';

/** Where the learner is: the step, and the route each branch so far took (by branch id; 'main' when none matched). */
export interface StepPlace {
  stepIndex: number;
  routes: Record<string, string>;
}

/** Whether a step is part of the lesson under these routes: it belongs to no route, or to the route its branch took. */
export function stepApplies(step: Step, routes: Record<string, string>): boolean {
  return !step.route || routes[step.route.branch] === step.route.id;
}

/** The first step after `from` that applies, or `lesson.steps.length` when none does. */
export function nextStepIndex(lesson: Lesson, from: number, routes: Record<string, string>): number {
  for (let i = from + 1; i < lesson.steps.length; i++) {
    if (stepApplies(lesson.steps[i], routes)) return i;
  }
  return lesson.steps.length;
}

/** The last step before `from` that applies, or null when none does. */
export function prevStepIndex(lesson: Lesson, from: number, routes: Record<string, string>): number | null {
  for (let i = Math.min(from, lesson.steps.length) - 1; i >= 0; i--) {
    if (stepApplies(lesson.steps[i], routes)) return i;
  }
  return null;
}

/** The step the learner is on, or undefined past the end. */
export function stepAt(lesson: Lesson, place: Pick<StepPlace, 'stepIndex'>): Step | undefined {
  return lesson.steps[place.stepIndex];
}

/**
 * The step the learner was on before this one: the last earlier step that
 * applies, passing over branches and rewinds, which show nothing.
 */
export function stepBefore(lesson: Lesson, place: StepPlace): Step | undefined {
  for (let i = prevStepIndex(lesson, place.stepIndex, place.routes); i !== null; i = prevStepIndex(lesson, i, place.routes)) {
    const kind = lesson.steps[i].kind;
    if (kind !== 'branch' && kind !== 'rewind') return lesson.steps[i];
  }
  return undefined;
}
