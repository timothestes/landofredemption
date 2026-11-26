import { generateGameCode } from '@/app/brackets/lib/gameCode';
import { SESSION_KEY_PREFIX } from '@/app/brackets/lib/gameParams';

export const FIRST_BATTLE_LESSON_ID = 'first-battle';

/** What the play page reads from sessionStorage for a lesson (see GameParams in app/play/[code]/client.tsx). */
export interface LessonGameParams {
  role: 'lesson';
  lessonId: string;
  /** A lesson has no saved deck and no account: these stay empty. */
  deckId: '';
  displayName: '';
  supabaseUserId: '';
}

/**
 * Starts a lesson the way a Gauntlet starts a one-person game: make a six
 * character game code, leave the table's parameters in sessionStorage under
 * `stdb_game_params_<CODE>`, then open `/play/<CODE>`.
 */
export function startLesson(
  navigate: (path: string) => void,
  lessonId: string = FIRST_BATTLE_LESSON_ID,
): void {
  const code = generateGameCode();
  const params: LessonGameParams = {
    role: 'lesson',
    lessonId,
    deckId: '',
    displayName: '',
    supabaseUserId: '',
  };
  sessionStorage.setItem(SESSION_KEY_PREFIX + code, JSON.stringify(params));
  navigate(`/play/${code}`);
}
