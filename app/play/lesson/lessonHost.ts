// Hosting a "Learn to play" lesson on the play page: how a lesson is asked
// for (session parameters) and what the table needs to start one (setup).
//
// Spec: docs/superpowers/specs/2026-11-25-learn-to-play-lesson-design.md §3.

import type { GameCardData } from '@/app/play/utils/convertToGoldfishDeck';
import teachingCards from '@/app/learn/lessons/beginnings.generated.json';

/** Where a lesson sends the learner instead of the /play lobby. */
export const LESSON_HOME_PATH = '/learn';

/**
 * Everything `create_lesson_game` needs apart from the game code. The decks
 * are JSON arrays of cards in the shape `create_solo_game` takes
 * (GameCardData), dealt in array order with no shuffle: the first card is the
 * top of the deck. The learner is seat 0, the opponent seat 1.
 */
export interface LessonSetup {
  lessonId: string;
  displayNameLearner: string;
  displayNameOpponent: string;
  deckDataLearner: string;
  deckDataOpponent: string;
  /** Opening hand sizes. A Lost Soul drawn into the opening hand goes to the
   *  Land of Bondage and is replaced, as on any table. */
  handSizeLearner: number;
  handSizeOpponent: number;
  firstSeat: 0 | 1;
}

// ---------------------------------------------------------------------------
// Session parameters
// ---------------------------------------------------------------------------

/** The session parameters that open the table as a lesson. Stored under
 *  `stdb_game_params_<CODE>`, the key every way onto the play page uses. */
export interface LessonGameParams {
  role: 'lesson';
  lessonId: string;
  deckId: '';
  displayName: '';
  supabaseUserId: '';
}

export function lessonGameParams(lessonId: string): LessonGameParams {
  return { role: 'lesson', lessonId, deckId: '', displayName: '', supabaseUserId: '' };
}

/** Write the parameters for a lesson table at /play/<code>. Call it right
 *  before navigating there. Needs sessionStorage, so browser only. */
export function writeLessonGameParams(code: string, lessonId: string): void {
  sessionStorage.setItem(`stdb_game_params_${code}`, JSON.stringify(lessonGameParams(lessonId)));
}

// ---------------------------------------------------------------------------
// Setups
// ---------------------------------------------------------------------------

interface TeachingCard {
  name: string;
  set: string;
  imgFile: string;
  type: string;
  brigade: string;
  strength: string;
  toughness: string;
  alignment: string;
  identifier: string;
  specialAbility: string;
  reference: string;
}

function teachingCard(name: string): GameCardData {
  const card = (teachingCards as TeachingCard[]).find((c) => c.name === name || c.name.startsWith(`${name} `));
  if (!card) throw new Error(`No teaching card named "${name}"`);
  return {
    cardName: card.name,
    cardSet: card.set,
    cardImgFile: card.imgFile,
    cardType: card.type,
    brigade: card.brigade,
    strength: card.strength,
    toughness: card.toughness,
    alignment: card.alignment,
    identifier: card.identifier,
    reference: card.reference,
    specialAbility: card.specialAbility,
    isReserve: false,
  };
}

/**
 * PLACEHOLDER. NOT THE LESSON. A small working deal so the table can host a
 * lesson game before the real lesson data is plugged in. The real setup is
 * `firstBattleGameSetup()` in app/learn/lessons/firstBattle/lesson.ts; when
 * it is wired in, delete this function and everything only it uses.
 *
 * Learner (seat 0), opening hand of 5: Othniel, Strength, Philistine Shield
 * Bearer, then two fillers once the two Lost Souls have gone to the Land of
 * Bondage. Opponent (seat 1) the same way with Asahel, Abishai, Pharaoh.
 */
function placeholderFirstBattleSetup(): LessonSetup {
  const learner = [
    'Othniel',
    'Lost Soul "Captive"',
    'Strength',
    'Lost Soul "Widow"',
    'Philistine Shield Bearer',
    'Samuel',
    'Dedication of Samuel',
    'Gideon',
    'Goliath\'s Spear',
    'Samson',
    'Son of God',
    'Goliath',
  ];
  const opponent = [
    'Asahel',
    'Lost Soul "Lost Boy"',
    'Abishai',
    'Lost Soul "Prisoner"',
    'Pharaoh',
    'Joab',
    'Bravery of David',
    'Jonathan',
    'Lance',
    'Loyalty of Jonathan',
    'Taskmaster',
    'Lost Soul "Shut Door"',
  ];
  return {
    lessonId: 'first-battle',
    displayNameLearner: 'You',
    displayNameOpponent: 'Placeholder opponent',
    deckDataLearner: JSON.stringify(learner.map(teachingCard)),
    deckDataOpponent: JSON.stringify(opponent.map(teachingCard)),
    handSizeLearner: 5,
    handSizeOpponent: 5,
    firstSeat: 0,
  };
}

/** The setup for a lesson id, or null when there is no such lesson. */
export function getLessonSetup(lessonId: string): LessonSetup | null {
  if (lessonId === 'first-battle') return placeholderFirstBattleSetup();
  return null;
}
