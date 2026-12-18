import { loadMyDeckListAction } from "../actions";

type DeckListLoad = ReturnType<typeof loadMyDeckListAction>;

// The builder asks for the deck list when the pointer or the keyboard reaches
// a menu row that opens a deck picker (Load Deck, Replace Good, Replace Evil),
// so the list is usually back by the time the row is clicked. Only those rows
// ask: Next runs server actions one at a time, and a load started for every
// menu open would hold up Duplicate and Save behind it.
const FRESH_MS = 10_000;
let early: { at: number; result: DeckListLoad } | null = null;

/** Ask for the deck list now, unless a load asked for in the last ten seconds is still usable. */
export function startDeckListLoad(): void {
  if (early && Date.now() - early.at < FRESH_MS) return;
  const result = loadMyDeckListAction();
  // A failed load is not kept: the picker that opens next asks again. (This
  // also stops an unread failure being reported as unhandled.)
  const forget = () => {
    if (early?.result === result) early = null;
  };
  result.then((r) => { if (!r.success) forget(); }, forget);
  early = { at: Date.now(), result };
}

/**
 * The deck list for a picker that is opening: the load already asked for, if
 * it is fresh, or a new one. A load serves one picker: once it has answered
 * it is dropped, so the next picker asks again. (Not dropped at once: React's
 * development double effect reads it twice.)
 */
export function takeDeckListLoad(): DeckListLoad {
  const mine = early;
  if (!mine || Date.now() - mine.at >= FRESH_MS) return loadMyDeckListAction();
  const drop = () => {
    if (early === mine) early = null;
  };
  mine.result.then(drop, drop);
  return mine.result;
}
