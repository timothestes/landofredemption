// A finished lesson is remembered in this browser only. Nothing goes to a server.

import { positionKey } from './runner/lessonResume';

const key = (lessonId: string) => `learn:${lessonId}:done`;

export function markLessonDone(lessonId: string): void {
  try {
    localStorage.setItem(key(lessonId), '1');
  } catch {
    // Storage is blocked: the lesson still works, /learn just won't show it as done.
  }
}

export function isLessonDone(lessonId: string): boolean {
  try {
    return localStorage.getItem(key(lessonId)) !== null;
  } catch {
    return false;
  }
}

/**
 * Forgets where the learner was in every lesson but `lessonId`. The game
 * server keeps one lesson game per browser: starting a lesson deletes the
 * others' games, so a place saved in one of them has no game to go back to
 * and /learn must not go on offering to continue it. Which lessons are done
 * is kept.
 */
export function clearOtherSavedPlaces(lessonId: string): void {
  try {
    const keep = positionKey(lessonId);
    const others: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k !== keep && /^learn:.+:position$/.test(k)) others.push(k);
    }
    for (const k of others) localStorage.removeItem(k);
  } catch {
    // Storage is blocked: there was nothing saved.
  }
}
