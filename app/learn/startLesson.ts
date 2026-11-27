import { generateGameCode } from '@/app/brackets/lib/gameCode';
import { SESSION_KEY_PREFIX } from '@/app/brackets/lib/gameParams';
import { clearOtherSavedPlaces } from './lessonProgress';

/** What the play page reads from sessionStorage for a lesson (see GameParams in app/play/[code]/client.tsx). */
export interface LessonGameParams {
  role: 'lesson';
  lessonId: string;
  /** A lesson has no saved deck and no account: these stay empty. */
  deckId: '';
  displayName: '';
  supabaseUserId: '';
}

function openLessonTable(navigate: (path: string) => void, code: string, lessonId: string): void {
  const params: LessonGameParams = {
    role: 'lesson',
    lessonId,
    deckId: '',
    displayName: '',
    supabaseUserId: '',
  };
  sessionStorage.setItem(SESSION_KEY_PREFIX + code, JSON.stringify(params));
  // This lesson's game is about to be the only lesson game this browser has
  // on the game server (create_lesson_game deletes the rest).
  clearOtherSavedPlaces(lessonId);
  navigate(`/play/${code}`);
}

/**
 * Starts a lesson the way a Gauntlet starts a one-person game: make a six
 * character game code, leave the table's parameters in sessionStorage under
 * `stdb_game_params_<CODE>`, then open `/play/<CODE>`. Any place saved in
 * another lesson is forgotten.
 */
export function startLesson(navigate: (path: string) => void, lessonId: string): void {
  openLessonTable(navigate, generateGameCode(), lessonId);
}

/**
 * Goes back to a lesson already under way on the table at `/play/<code>`
 * (see app/learn/runner/lessonResume.ts). The table picks the lesson up where
 * it was if its game is still there, and starts a new one if it is not.
 */
export function continueLesson(navigate: (path: string) => void, code: string, lessonId: string): void {
  openLessonTable(navigate, code, lessonId);
}
