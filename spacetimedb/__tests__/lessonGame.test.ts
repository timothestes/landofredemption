import { describe, it, expect } from 'vitest';
import {
  LESSON_DECK_MAX_BYTES,
  LESSON_DECK_MAX_CARDS,
  LESSON_ID_MAX_CHARS,
  landsFaceDownInLesson,
  lessonGamesOwnedBy,
  lessonInputError,
  lessonPriorityError,
  ownsLessonGame,
  seatInHandAfterFlip,
  utf8ByteLength,
  writtenOrderZoneIndices,
  type LessonGameInput,
} from '../src/lessonGame';

const deckOf = (count: number) =>
  JSON.stringify(Array.from({ length: count }, (_, i) => ({ cardName: `Card ${i}` })));

// A one-card deck whose JSON is exactly `bytes` bytes long.
const deckOfBytes = (bytes: number) => {
  const empty = JSON.stringify([{ cardName: '' }]);
  return JSON.stringify([{ cardName: 'x'.repeat(bytes - empty.length) }]);
};

const input = (over: Partial<LessonGameInput> = {}): LessonGameInput => ({
  lessonId: 'first-battle',
  deckDataLearner: deckOf(12),
  deckDataOpponent: deckOf(12),
  handSizeLearner: 4n,
  handSizeOpponent: 3n,
  firstSeat: 0n,
  ...over,
});

describe('writtenOrderZoneIndices (no-shuffle deal)', () => {
  // What drawCardsForPlayer does to find the top of the deck: the deck cards,
  // lowest zoneIndex first.
  const drawOrder = (cards: { cardName: string; isReserve?: boolean }[]) => {
    const indices = writtenOrderZoneIndices(cards);
    return cards
      .map((card, i) => ({ card, zoneIndex: indices[i] }))
      .filter((c) => !c.card.isReserve)
      .sort((a, b) => (a.zoneIndex < b.zoneIndex ? -1 : a.zoneIndex > b.zoneIndex ? 1 : 0))
      .map((c) => c.card.cardName);
  };

  it('puts the first card written on top and keeps the rest in written order', () => {
    const cards = ['Silas', 'Lost Soul A', 'Strength', 'Ahab', 'Son of God'].map((cardName) => ({ cardName }));
    expect(writtenOrderZoneIndices(cards)).toEqual([0n, 1n, 2n, 3n, 4n]);
    expect(drawOrder(cards)).toEqual(['Silas', 'Lost Soul A', 'Strength', 'Ahab', 'Son of God']);
  });

  it('numbers the deck without gaps when reserve cards sit between deck cards', () => {
    const cards = [
      { cardName: 'Silas' },
      { cardName: 'Reserve card', isReserve: true },
      { cardName: 'Strength' },
      { cardName: 'Ahab' },
    ];
    expect(writtenOrderZoneIndices(cards)).toEqual([0n, 1n, 1n, 2n]);
    expect(drawOrder(cards)).toEqual(['Silas', 'Strength', 'Ahab']);
  });

  it('handles an empty deck', () => expect(writtenOrderZoneIndices([])).toEqual([]));
});

describe('seatInHandAfterFlip', () => {
  it('leaves the seat in hand on the learner in a lesson, whoever the turn passes to', () => {
    expect(seatInHandAfterFlip(1n, 0n)).toBe(0n);
    expect(seatInHandAfterFlip(0n, 0n)).toBe(0n);
    expect(seatInHandAfterFlip(0n, 1n)).toBe(1n);
  });

  it('still hands the controls to the new turn player in a Gauntlet', () => {
    expect(seatInHandAfterFlip(1n, undefined)).toBe(1n);
    expect(seatInHandAfterFlip(0n, undefined)).toBe(0n);
  });
});

describe('one lesson game per identity', () => {
  const me = 'aa', other = 'bb';
  const lesson = (gameId: bigint, createdByHex = me) => ({ gameId, isLesson: true, createdByHex });
  const ordinary = (gameId: bigint, createdByHex = me) => ({ gameId, isLesson: false, createdByHex });

  it('finds every lesson game the sender started, once each', () => {
    // A solo game holds two Player rows for the sender, so each game is listed twice.
    const held = [lesson(7n), lesson(7n), ordinary(8n), ordinary(8n), lesson(9n), lesson(9n)];
    expect(lessonGamesOwnedBy(held, me)).toEqual([7n, 9n]);
  });

  it('never picks a Gauntlet or an ordinary game, even one the sender created', () => {
    expect(lessonGamesOwnedBy([ordinary(8n), ordinary(8n)], me)).toEqual([]);
    expect(ownsLessonGame(ordinary(8n), me)).toBe(false);
  });

  it("never picks someone else's lesson game", () => {
    expect(lessonGamesOwnedBy([lesson(7n, other)], me)).toEqual([]);
    expect(ownsLessonGame(lesson(7n, other), me)).toBe(false);
  });

  it('lets the identity that started a lesson end it', () => {
    expect(ownsLessonGame(lesson(7n), me)).toBe(true);
  });

  it('has nothing to delete for a first-time learner', () => expect(lessonGamesOwnedBy([], me)).toEqual([]));
});

describe('lessonInputError (input caps)', () => {
  it('accepts an ordinary lesson', () => expect(lessonInputError(input())).toBeNull());

  it('caps lessonId at 40 characters', () => {
    expect(lessonInputError(input({ lessonId: 'a'.repeat(LESSON_ID_MAX_CHARS) }))).toBeNull();
    expect(lessonInputError(input({ lessonId: 'a'.repeat(LESSON_ID_MAX_CHARS + 1) }))).toBe('lessonId is too long');
  });

  it('caps each deck at 40 cards', () => {
    const full = deckOf(LESSON_DECK_MAX_CARDS);
    const over = deckOf(LESSON_DECK_MAX_CARDS + 1);
    expect(lessonInputError(input({ deckDataLearner: full, deckDataOpponent: full }))).toBeNull();
    expect(lessonInputError(input({ deckDataLearner: over }))).toBe('Learner deck has too many cards');
    expect(lessonInputError(input({ deckDataOpponent: over }))).toBe('Opponent deck has too many cards');
  });

  it('caps each deck at 40 KB of JSON', () => {
    const full = deckOfBytes(LESSON_DECK_MAX_BYTES);
    const over = deckOfBytes(LESSON_DECK_MAX_BYTES + 1);
    expect(utf8ByteLength(full)).toBe(40 * 1024);
    expect(lessonInputError(input({ deckDataLearner: full, deckDataOpponent: full }))).toBeNull();
    expect(lessonInputError(input({ deckDataLearner: over }))).toBe('Learner deck data is too large');
    expect(lessonInputError(input({ deckDataOpponent: over }))).toBe('Opponent deck data is too large');
  });

  it('measures the deck in bytes, not characters', () => {
    // 21,000 two-byte characters: under the cap by length, over it by size.
    const deck = JSON.stringify([{ cardName: 'é'.repeat(21_000) }]);
    expect(deck.length).toBeLessThan(LESSON_DECK_MAX_BYTES);
    expect(lessonInputError(input({ deckDataLearner: deck }))).toBe('Learner deck data is too large');
  });

  it('caps hand sizes at 16', () => {
    expect(lessonInputError(input({ handSizeLearner: 16n, handSizeOpponent: 16n }))).toBeNull();
    expect(lessonInputError(input({ handSizeLearner: 17n }))).toBe('Hand size is too large');
    expect(lessonInputError(input({ handSizeOpponent: 17n }))).toBe('Hand size is too large');
  });

  it('allows an opening hand of zero', () => {
    expect(lessonInputError(input({ handSizeOpponent: 0n }))).toBeNull();
  });

  it('rejects a first seat that is not 0 or 1', () => {
    expect(lessonInputError(input({ firstSeat: 1n }))).toBeNull();
    expect(lessonInputError(input({ firstSeat: 2n }))).toBe('firstSeat must be 0 or 1');
  });

  it('rejects deck data that is missing or not a list of cards', () => {
    expect(lessonInputError(input({ deckDataLearner: '' }))).toBe('Both seats need deck data');
    expect(lessonInputError(input({ deckDataOpponent: '' }))).toBe('Both seats need deck data');
    expect(lessonInputError(input({ deckDataLearner: 'not json' }))).toBe('Invalid deck data');
    expect(lessonInputError(input({ deckDataLearner: '{"cardName":"Silas"}' }))).toBe('Invalid deck data');
    expect(lessonInputError(input({ deckDataOpponent: '[]' }))).toBe('Invalid deck data');
  });
});

describe('utf8ByteLength', () => {
  it('matches the real encoded size', () => {
    for (const s of ['', 'Silas', 'é', 'Señor', '漢字', '🙂 ok', 'a🙂é漢']) {
      expect(utf8ByteLength(s)).toBe(Buffer.byteLength(s, 'utf8'));
    }
  });
});

describe('lessonPriorityError (request_lesson_priority checks)', () => {
  const ok = { isLesson: true, status: 'playing', requesterOwnedBySender: true, hasPending: false };
  it('lets a lesson seat ask', () => expect(lessonPriorityError(ok)).toBeNull());
  it('is for lesson games only', () =>
    expect(lessonPriorityError({ ...ok, isLesson: false })).toBe('Not a lesson game'));
  it('needs a game in play', () =>
    expect(lessonPriorityError({ ...ok, status: 'waiting' })).toBe('Game is not in playing state'));
  it('asks only for one of the sender’s own seats', () =>
    expect(lessonPriorityError({ ...ok, requesterOwnedBySender: false })).toBe('Not your seat'));
  it('refuses a second pending request from the same seat', () =>
    expect(lessonPriorityError({ ...ok, hasPending: true })).toBe('You already have a pending search request'));
});

describe('landsFaceDownInLesson', () => {
  it('is true for an Artifact played from hand to territory', () =>
    expect(landsFaceDownInLesson('Artifact', 'hand', 'territory')).toBe(true));
  it('is false for any other card type', () => {
    expect(landsFaceDownInLesson('Fortress', 'hand', 'territory')).toBe(false);
    expect(landsFaceDownInLesson('Hero', 'hand', 'territory')).toBe(false);
  });
  it('is false for an Artifact leaving any other zone', () =>
    expect(landsFaceDownInLesson('Artifact', 'reserve', 'territory')).toBe(false));
  it('is false for an Artifact going anywhere else', () =>
    expect(landsFaceDownInLesson('Artifact', 'hand', 'discard')).toBe(false));
});
