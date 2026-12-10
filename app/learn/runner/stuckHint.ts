// BaboonyTim's hint for a learner who has done nothing on an action step for
// a while: what he says, and what he rings. Pure; the clock is the play layer's.

import type { DoStep, TableSnapshot } from '../lessons/types';
import type { LessonGate, ResolvedTarget } from './lessonRunner';

/** How long a learner may sit on an action step, with nothing done, before the hint. */
export const STUCK_HINT_MS = 10_000;
/** The same, on a step where they choose between things: a choice is thought over, and read up on. */
export const STUCK_CHOICE_MS = 20_000;

/** The words a wrong-move line opens with, which a hint has no wrong move to answer. */
const REACTION = /^Not (quite|that one|that)\.\s+/;

/**
 * The step's first wrong-move line, as a plain instruction: "Not quite. Take
 * Samson…" says "Take Samson…". Null for a step with no such line.
 */
export function hintLine(step: DoStep): string | null {
  const first = step.notThatOne[0];
  return first ? first.replace(REACTION, '') : null;
}

/**
 * Everything the step would take, for the hint to ring: every card the gate
 * lets move, every card whose menu it opens, and every live control. Never
 * just the right one, so a hint never chooses for the learner. A step that
 * waits for a phase rings the phase bar alone: the moves beside it are
 * optional. The same for a step that waits for End Turn: a character that
 * may go down first is the learner's to think of. A card in a deck is ringed
 * where a search window shows it, and otherwise not at all. When the step
 * names the souls the soul chooser may give up, those souls are ringed in it,
 * not the chooser.
 *
 * `windowOpen`: a window is over the table (a deck search, the soul
 * chooser). The learner works in it, so only what it shows is ringed, when
 * any of the targets is there.
 */
export function hintTargets(gate: LessonGate, table: TableSnapshot, windowOpen = false): ResolvedTarget[] {
  if (gate.phases?.length) return [{ kind: 'control', control: 'phase-bar' }];
  if (gate.controls.includes('end-turn')) return [{ kind: 'control', control: 'end-turn' }];
  return everyTarget(gate, table, windowOpen);
}

/** Every card and control the gate would take, optional or not. */
function everyTarget(gate: LessonGate, table: TableSnapshot, windowOpen = false): ResolvedTarget[] {
  const targets: ResolvedTarget[] = [];
  const seen = new Set<string>();
  const ring = (cardId: string, menu: boolean) => {
    const c = table.cards.find((x) => x.id === cardId);
    if (!c || seen.has(cardId)) return;
    const card = { seat: c.homeSeat, name: c.name };
    if (c.zone !== 'deck') targets.push({ kind: 'card', cardId, card });
    else if (menu || gate.search === cardId) targets.push({ kind: 'windowCard', cardId, card });
    else return;
    seen.add(cardId);
  };
  for (const m of gate.moves) ring(m.cardId, false);
  for (const m of gate.menus) ring(m.cardId, true);
  for (const control of gate.controls) {
    if (control === 'soul-chooser' && gate.souls) {
      for (const id of gate.souls) {
        const c = table.cards.find((x) => x.id === id);
        if (c) targets.push({ kind: 'windowCard', cardId: id, card: { seat: c.homeSeat, name: c.name } });
      }
    } else targets.push({ kind: 'control', control });
  }
  const inWindow = targets.filter((t) => t.kind === 'windowCard');
  return windowOpen && inWindow.length > 0 ? inWindow : targets;
}

/**
 * How long to wait before the hint: longer when the step is a choice, more
 * than one thing it would take. The phase bar counts as one thing, and the
 * optional moves a phase step (or an End Turn step) allows beside it as more.
 */
export function stuckDelay(gate: LessonGate, table: TableSnapshot): number {
  const things = everyTarget(gate, table).length + (gate.phases?.length ? 1 : 0);
  return things > 1 ? STUCK_CHOICE_MS : STUCK_HINT_MS;
}
