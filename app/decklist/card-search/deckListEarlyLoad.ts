import { loadMyDeckListAction } from "../actions";

type DeckListLoad = ReturnType<typeof loadMyDeckListAction>;

// The builder asks for the deck list when the pointer or the keyboard reaches
// a menu row that opens a deck picker (Load Deck, Replace Good, Replace Evil),
// so the list is usually back by the time the row is clicked. Only those rows
// ask: Next runs server actions one at a time, and a load started for every
// menu open would hold up Duplicate and Save behind it.
//
// A load is reused only for that click. Once answered it is good for a moment
// (a deck saved, copied or deleted after it would be missing), and one that is
// still out after a few seconds is not waited on.
const ANSWERED_MS = 1_500;
const IN_FLIGHT_MS = 5_000;
let early: { sentAt: number; answeredAt: number | null; result: DeckListLoad } | null = null;

function usable(load: NonNullable<typeof early>): boolean {
  const now = Date.now();
  return load.answeredAt === null
    ? now - load.sentAt < IN_FLIGHT_MS
    : now - load.answeredAt < ANSWERED_MS;
}

/** Ask for the deck list now, unless a load already asked for is still usable. */
export function startDeckListLoad(): void {
  if (early && usable(early)) return;
  const result = loadMyDeckListAction();
  const load = { sentAt: Date.now(), answeredAt: null as number | null, result };
  // A failed load is not kept: the picker that opens next asks again. (This
  // also stops an unread failure being reported as unhandled.)
  const forget = () => {
    if (early === load) early = null;
  };
  result.then(
    (r) => (r.success ? (load.answeredAt = Date.now()) : forget()),
    forget,
  );
  early = load;
}

/** Drop any load asked for: the user's decks have changed since (a save, a new deck, a delete). */
export function forgetDeckListLoad(): void {
  early = null;
}

/**
 * The deck list for a picker that is opening: the load already asked for, if
 * it is still usable, or a new one. A load serves one picker: once it has
 * answered it is dropped, so the next picker asks again. (Not dropped at once:
 * React's development double effect reads it twice.)
 */
export function takeDeckListLoad(): DeckListLoad {
  const mine = early;
  if (!mine || !usable(mine)) return loadMyDeckListAction();
  const drop = () => {
    if (early === mine) early = null;
  };
  mine.result.then(drop, drop);
  return mine.result;
}
