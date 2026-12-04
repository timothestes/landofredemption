// Remembering where a learner is, so that reloading the lesson page comes
// back to the same step on the same table instead of starting over.
//
// The game itself lives on the game server and survives a reload. What a
// reload loses is the runner's progress (which step, which bubble, how many
// of an opponent step's actions have landed, whether Next had been tapped on
// a step that waits for it, and where the cards were when the step began).
// That is what is saved here, in this browser's localStorage, one position
// per lesson.
//
// A saved position is only ever used for the exact thing it was saved for:
// the same lesson, the same game on the server, and the same script. The
// script is named by a fingerprint of the whole lesson (cards, decks, steps
// and wording), so a position saved under an older script is dropped and the
// lesson starts fresh. Nothing here knows what any step says or does.
//
// No React, no SpacetimeDB, and only types from the runner, so /learn can
// read a position without loading the table.

import type { Lesson } from '../lessons/types';
import type { Baseline, BaselineEntry, LessonProgress } from './lessonRunner';
import { stepApplies } from './stepOrder';

/** The game a lesson is being played on. */
export interface LessonGameRef {
  /** The six-character code in the table's address, /play/<code>. */
  code: string;
  /** The game row's id on the game server, as a string. */
  gameId: string;
}

export interface SavedPosition {
  /** 2 since routes were added. A version 1 position reads back with no routes taken. */
  v: 2;
  lessonId: string;
  code: string;
  gameId: string;
  /** lessonScriptVersion() of the lesson the position was saved under. */
  script: string;
  stepIndex: number;
  /** Which bubble of a `say` step was showing. */
  bubbleIndex: number;
  /** How many actions of an `opponent` step had been seen on the table. */
  actionIndex: number;
  /** Next had been tapped on an `opponent` step that waits for it before acting. */
  nextTapped: boolean;
  /** Where the cards were when the step began (see the runner's Baseline). */
  baseline: Baseline | null;
  /** The lesson is on its completion screen. */
  complete: boolean;
  /** Date.now() when the position last changed. */
  savedAt: number;
  /** The route each branch so far took, by branch id (see the runner's LessonProgress). */
  routes: Record<string, string>;
  /**
   * Where the cards were when each step a rewind may go back to began (see
   * the runner's LessonProgress). A version 2 position saved without it reads
   * back with none.
   */
  rewindBaselines: Record<string, Baseline>;
  /** The routes rewinds took back (see the runner's LessonProgress). Absent when none was. */
  takenBack?: Record<string, string>;
}

/**
 * /learn offers "Continue the lesson" for a position this recent. The game
 * server deletes a lesson game that has been left (no tab connected) and idle
 * for 30 minutes, at its next hourly sweep, so an older one is very likely
 * gone. If it is gone anyway, the table starts a new lesson.
 */
export const CONTINUE_OFFER_MS = 90 * 60 * 1000;

// ---------------------------------------------------------------------------
// The script's fingerprint
// ---------------------------------------------------------------------------

const versions = new WeakMap<Lesson, string>();

/**
 * A short fingerprint of everything in a lesson. Any change to the script
 * (a step added, a line reworded, a deck reordered) gives a different one.
 */
export function lessonScriptVersion(lesson: Lesson): string {
  const known = versions.get(lesson);
  if (known) return known;
  const json = JSON.stringify(lesson);
  // FNV-1a, 32 bit.
  let hash = 0x811c9dc5;
  for (let i = 0; i < json.length; i++) {
    hash ^= json.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const version = `${(hash >>> 0).toString(36)}-${json.length.toString(36)}`;
  versions.set(lesson, version);
  return version;
}

// ---------------------------------------------------------------------------
// Progress to a saved position, and back
// ---------------------------------------------------------------------------

/** What to save for the runner's progress on `game`. */
export function toSavedPosition(
  lesson: Lesson,
  game: LessonGameRef,
  progress: LessonProgress,
  now: number,
): SavedPosition {
  return {
    v: 2,
    lessonId: lesson.id,
    code: game.code,
    gameId: game.gameId,
    script: lessonScriptVersion(lesson),
    stepIndex: progress.stepIndex,
    bubbleIndex: progress.bubbleIndex,
    actionIndex: progress.actionIndex,
    nextTapped: progress.nextTapped,
    baseline: progress.baseline,
    complete: lesson.steps[progress.stepIndex]?.kind === 'complete',
    savedAt: now,
    routes: progress.routes,
    rewindBaselines: progress.rewindBaselines,
    ...(progress.takenBack ? { takenBack: progress.takenBack } : {}),
  };
}

/** Whether two saved positions are the same place (when they were saved aside). */
export function samePosition(a: SavedPosition, b: SavedPosition): boolean {
  return JSON.stringify({ ...a, savedAt: 0 }) === JSON.stringify({ ...b, savedAt: 0 });
}

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;
const isPos = (value: unknown): value is number | null => value === null || (typeof value === 'number' && Number.isFinite(value));

function isBaselineEntry(value: unknown): value is BaselineEntry {
  if (typeof value !== 'object' || value === null) return false;
  const e = value as Record<string, unknown>;
  return typeof e.zone === 'string' && (e.ownerSeat === 0 || e.ownerSeat === 1) && isPos(e.posX) && isPos(e.posY);
}

function isBaseline(value: unknown): value is Baseline {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && Object.values(value).every(isBaselineEntry);
}

function isRoutes(value: unknown): value is Record<string, string> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && Object.values(value).every((r) => typeof r === 'string');
}

function isRewindBaselines(value: unknown): value is Record<string, Baseline> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && Object.values(value).every(isBaseline);
}

/** Reads what was stored. Anything that is not a whole, well-formed position is null. */
export function parseSavedPosition(raw: string | null | undefined): SavedPosition | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const p = value as Record<string, unknown>;
  // Version 1 was saved before routes, by lessons with no branches: no route taken.
  const routes: Record<string, string> | null = p.v === 1 ? {} : p.v === 2 && isRoutes(p.routes) ? p.routes : null;
  // Saved before rewinds were (version 1, or an early version 2): none. One
  // that does not read back whole spoils the position, unlike the step's own
  // baseline: the runner cannot take it again once the table has moved on.
  const rewindBaselines: unknown = p.v === 2 && p.rewindBaselines !== undefined ? p.rewindBaselines : {};
  if (
    !routes || !isRewindBaselines(rewindBaselines) ||
    typeof p.lessonId !== 'string' || typeof p.gameId !== 'string' || typeof p.script !== 'string' ||
    // The code becomes part of an address (/play/<code>).
    typeof p.code !== 'string' || !/^[A-Za-z0-9]+$/.test(p.code) ||
    !isCount(p.stepIndex) || !isCount(p.bubbleIndex) || !isCount(p.actionIndex) ||
    typeof p.complete !== 'boolean' || typeof p.savedAt !== 'number'
  ) {
    return null;
  }
  return {
    v: 2,
    lessonId: p.lessonId,
    code: p.code,
    gameId: p.gameId,
    script: p.script,
    stepIndex: p.stepIndex,
    bubbleIndex: p.bubbleIndex,
    actionIndex: p.actionIndex,
    // Anything but a plain yes is a no: the line and its Next are shown again.
    nextTapped: p.nextTapped === true,
    // A baseline that does not read back whole is left out: the runner takes
    // a new one from the table as it stands.
    baseline: isBaseline(p.baseline) ? p.baseline : null,
    complete: p.complete,
    savedAt: p.savedAt,
    routes,
    rewindBaselines,
    // One that does not read back whole is left out: a line meant for a
    // learner who saw the trap is then not said.
    ...(isRoutes(p.takenBack) ? { takenBack: p.takenBack } : {}),
  };
}

/**
 * The progress to start the runner from, or null when `saved` is not for
 * this lesson, this game and this script (or does not fit the script), in
 * which case the lesson starts from the beginning on a new game.
 *
 * The runner picks up exactly where it was: it has the step, the bubble, the
 * count of opponent actions already on the table and the step's baseline, so
 * what it finds on the table is judged as it would have been without the
 * reload. An opponent step that waits for Next before it acts comes back with
 * its line and Next if Next had not been tapped, and carries on with its
 * actions if it had. What is not carried over is the passing state: a call
 * that was in flight is looked for on the table again, a "not that one" line
 * goes back to the step's own line, and a stopped lesson gets another try.
 */
export function resumeProgress(lesson: Lesson, game: LessonGameRef, saved: SavedPosition | null): LessonProgress | null {
  if (!saved) return null;
  if (saved.lessonId !== lesson.id || saved.code !== game.code || saved.gameId !== game.gameId) return null;
  if (saved.script !== lessonScriptVersion(lesson)) return null;
  const step = lesson.steps[saved.stepIndex];
  if (!step) return null;
  // A step of a route the saved routes did not take is never one the runner stops on.
  if (!stepApplies(step, saved.routes)) return null;
  if (step.kind === 'say' && saved.bubbleIndex >= step.bubbles.length) return null;
  if (step.kind === 'opponent' && saved.actionIndex > step.actions.length) return null;
  return {
    stepIndex: saved.stepIndex,
    bubbleIndex: step.kind === 'say' ? saved.bubbleIndex : 0,
    actionIndex: step.kind === 'opponent' ? saved.actionIndex : 0,
    actionSent: false,
    nextTapped: step.kind === 'opponent' && saved.nextTapped,
    missCount: 0,
    baseline: step.kind === 'say' || step.kind === 'do' ? saved.baseline : null,
    failure: null,
    routes: saved.routes,
    // On every kind of step: a rewind may come several steps later.
    rewindBaselines: saved.rewindBaselines,
    ...(saved.takenBack ? { takenBack: saved.takenBack } : {}),
  };
}

/** Whether /learn should offer to continue this position rather than only to start. */
export function canOfferContinue(saved: SavedPosition | null, lessonId: string, now: number): saved is SavedPosition {
  return !!saved && saved.lessonId === lessonId && !saved.complete && now - saved.savedAt < CONTINUE_OFFER_MS;
}

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

/** Beside `learn:<lessonId>:done` (app/learn/lessonProgress.ts). */
export const positionKey = (lessonId: string) => `learn:${lessonId}:position`;

/**
 * Games whose lesson was ended from this page. The runner may still be
 * winding down when a lesson is left; nothing more is saved for its game, so
 * leaving really does mean starting from the beginning next time.
 */
const endedGames = new Set<string>();

export function readSavedPosition(lessonId: string): SavedPosition | null {
  try {
    return parseSavedPosition(localStorage.getItem(positionKey(lessonId)));
  } catch {
    // Storage is blocked: the lesson still works, it just starts over on a reload.
    return null;
  }
}

export function writeSavedPosition(position: SavedPosition): void {
  if (endedGames.has(position.gameId)) return;
  try {
    localStorage.setItem(positionKey(position.lessonId), JSON.stringify(position));
  } catch {
    // Storage is blocked or full.
  }
}

/** Forget the saved position: the next lesson starts from the beginning. */
export function clearSavedPosition(lessonId: string): void {
  try {
    localStorage.removeItem(positionKey(lessonId));
  } catch {
    // Storage is blocked: there was nothing saved.
  }
}

/** The lesson on `gameId` is over (left, finished and left, or started again). */
export function forgetLessonGame(lessonId: string, gameId: string): void {
  endedGames.add(gameId);
  const saved = readSavedPosition(lessonId);
  // A position for another game (a lesson started since, in another tab) is not this one's to drop.
  if (saved && saved.gameId !== gameId) return;
  clearSavedPosition(lessonId);
}
