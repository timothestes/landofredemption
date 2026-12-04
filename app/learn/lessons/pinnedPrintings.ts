// Teaching cards that share a title, as the real game prints one card more
// than once. Each printing the lessons use is pinned by its Forge card id and
// gets its own file key; a lesson deals only one printing of a title, so the
// names on the table stay one per seat. Read by the Forge pull
// (scripts/learn/beginnings/pull.ts), the card lookup and the card tests.
// Dependency-free, so the scripts can import it.
export interface PinnedPrinting {
  /** The file key: the image is `/learn/cards/<key>.jpg`. */
  key: string;
  /** The card's title in the Forge, shared with the other printings. */
  title: string;
  forgeId: string;
  /** Its ability, word for word, so a lesson can tell the printings apart. */
  words: string;
}

export const PINNED_PRINTINGS: readonly PinnedPrinting[] = [
  // Lessons 1 to 4.
  { key: 'son-of-god', title: 'Son of God', forgeId: '3f04a135-1625-4d17-b9fb-ef4ba97035f1', words: 'Rescue a Lost Soul.' },
  // Lesson 5 on (Tim, 2026-11-30: "for this lesson and every lesson from this
  // point onward, we should use the son of god that says negate and rescue a
  // lost soul").
  { key: 'son-of-god-negate', title: 'Son of God', forgeId: 'f2dc4e5c-0be3-4fd8-867a-53d1301a09f3', words: 'Negate and rescue a Lost Soul.' },
];
