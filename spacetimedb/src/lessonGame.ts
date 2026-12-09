// Pure decisions for "Learn to play" lesson games (a solo game with a
// LessonGame row). No spacetimedb imports — keeps this unit-testable and
// publishable, like soloSeat.ts.

// Input caps for create_lesson_game: the first game-creating path the site
// offers to visitors with no account.
export const LESSON_ID_MAX_CHARS = 40;
export const LESSON_DECK_MAX_CARDS = 40;
export const LESSON_DECK_MAX_BYTES = 40 * 1024;
export const LESSON_HAND_MAX = 16n; // same as the table's hand limit

export interface LessonGameInput {
  lessonId: string;
  deckDataLearner: string;
  deckDataOpponent: string;
  handSizeLearner: bigint;
  handSizeOpponent: bigint;
  firstSeat: bigint;
}

// UTF-8 size of a string, counted by hand so the module does not depend on
// TextEncoder being present in the host.
export function utf8ByteLength(s: string): number {
  let bytes = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff) { bytes += 4; i++; } // surrogate pair
    else bytes += 3;
  }
  return bytes;
}

function deckError(deckData: string, who: string): string | null {
  if (!deckData) return 'Both seats need deck data';
  // The size check comes first so an oversized payload is never parsed.
  if (utf8ByteLength(deckData) > LESSON_DECK_MAX_BYTES) return `${who} deck data is too large`;
  let cards: unknown;
  try {
    cards = JSON.parse(deckData);
  } catch {
    return 'Invalid deck data';
  }
  if (!Array.isArray(cards) || cards.length === 0) return 'Invalid deck data';
  if (cards.length > LESSON_DECK_MAX_CARDS) return `${who} deck has too many cards`;
  return null;
}

// The reason create_lesson_game must reject this input, or null when it is fine.
export function lessonInputError(input: LessonGameInput): string | null {
  if (input.firstSeat !== 0n && input.firstSeat !== 1n) return 'firstSeat must be 0 or 1';
  if (input.lessonId.length > LESSON_ID_MAX_CHARS) return 'lessonId is too long';
  if (input.handSizeLearner > LESSON_HAND_MAX || input.handSizeOpponent > LESSON_HAND_MAX) {
    return 'Hand size is too large';
  }
  return deckError(input.deckDataLearner, 'Learner') ?? deckError(input.deckDataOpponent, 'Opponent');
}

// The reason request_lesson_priority must refuse, or null. In a lesson one
// identity holds both seats, so a seat asks for Action Priority by naming
// itself: the learner from the toolbar's Priority button, the scripted
// opponent from the lesson script. The request stays pending for the other
// seat to grant (a solo game's request_zone_search approves at once).
export function lessonPriorityError(args: {
  isLesson: boolean;
  status: string;
  requesterOwnedBySender: boolean;
  hasPending: boolean;
}): string | null {
  if (!args.isLesson) return 'Not a lesson game';
  if (args.status !== 'playing') return 'Game is not in playing state';
  if (!args.requesterOwnedBySender) return 'Not your seat';
  if (args.hasPending) return 'You already have a pending search request';
  return null;
}

// zoneIndex for each card of a deck dealt with no shuffle. Deck cards count
// 0, 1, 2… in the order written, and the draw takes the lowest zoneIndex
// first, so the first card written is the top of the deck. A reserve card
// keeps its array index, as the shuffled deal leaves it.
export function writtenOrderZoneIndices(cards: { isReserve?: unknown }[]): bigint[] {
  let nextDeckIndex = 0n;
  return cards.map((card, i) => (card.isReserve ? BigInt(i) : nextDeckIndex++));
}

// The seat in hand (SoloGame.activeSeat) after a turn flip. A Gauntlet hands
// the controls to the seat whose turn it now is; a lesson keeps them on the
// learner, so the board never turns round. learnerSeat is undefined when the
// game has no LessonGame row.
export function seatInHandAfterFlip(nextSeat: bigint, learnerSeat: bigint | undefined): bigint {
  return learnerSeat ?? nextSeat;
}

// In a lesson game an Artifact played from hand to territory lands face down,
// so the lesson can teach turning it over. Nothing else changes.
export function landsFaceDownInLesson(cardType: string, fromZone: string, toZone: string): boolean {
  return cardType === 'Artifact' && fromZone === 'hand' && toZone === 'territory';
}

export interface LessonOwnership {
  gameId: bigint;
  isLesson: boolean;       // the game has a LessonGame row
  createdByHex: string;    // Game.createdBy
}

// Only a lesson game, and only for the identity that created it. An ordinary
// game is never the sender's to delete, whoever created it.
export function ownsLessonGame(game: LessonOwnership, senderHex: string): boolean {
  return game.isLesson && game.createdByHex === senderHex;
}

// One lesson game per identity: the lesson games create_lesson_game deletes
// before it makes the new one. `games` is one entry per Player row the sender
// holds, so a game appears once per seat; each id comes back once.
export function lessonGamesOwnedBy(games: LessonOwnership[], senderHex: string): bigint[] {
  const ids: bigint[] = [];
  for (const game of games) {
    if (ownsLessonGame(game, senderHex) && !ids.includes(game.gameId)) ids.push(game.gameId);
  }
  return ids;
}
