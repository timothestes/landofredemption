// Helpers over the lesson `Expectation` union that need no table.

import type { Expectation } from '../lessons/types';

/**
 * Every leaf inside an expectation: the expectation itself when it is not a
 * compound, otherwise whatever its `anyOf`, `allOf` and `not` wrap, to any depth.
 */
export function flattenExpectations(e: Expectation): Expectation[] {
  switch (e.type) {
    case 'anyOf':
    case 'allOf':
      return e.of.flatMap(flattenExpectations);
    case 'not':
      return flattenExpectations(e.of);
    default:
      return [e];
  }
}

/**
 * The leaves a step wants to be true: what `anyOf` and `allOf` wrap, and
 * nothing under a `not`. The repairs use it, so a card named only to say where
 * it must not be is never slid anywhere.
 */
export function positiveLeaves(e: Expectation): Expectation[] {
  switch (e.type) {
    case 'anyOf':
    case 'allOf':
      return e.of.flatMap(positiveLeaves);
    case 'not':
      return [];
    default:
      return [e];
  }
}
