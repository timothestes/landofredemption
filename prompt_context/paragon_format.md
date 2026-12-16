# Paragon format

A summary of the Paragon Format Rules 1.3 (December 2026, by Kurt Hake) and where each part lives in the code. The full
rules are `DOCS.paragonRules` in `lib/resources.ts`.

## Deck building

| Rule | Server check (`utils/deckcheck/rules.ts`) | Rule id |
|---|---|---|
| Main deck exactly 40 | `checkParagonDeckSize` | `paragon-deck-size` |
| Reserve exactly 10 | `checkParagonReserveSize` | `paragon-reserve-size` |
| One current Paragon chosen | `checkParagonRequirements` | `paragon-choice` |
| The Paragon's four brigade minimums | `checkParagonRequirements` | `paragon-brigades` |
| No Lost Souls, not even Hopper | `checkParagonNoLostSouls` | `paragon-no-lost-souls` |
| Up to 7 Dominants, none in the Reserve | `checkParagonDominantLimit`, `checkReserveContents` | `paragon-dominant-limit` |
| One copy of any card, Legion included | the shared Type 1 copy rules, and `checkSpecialCards` with a limit of 1 | `t1-quantity-*`, `t1-special-card` |
| Card pool, promo list, and promos identical to a legal card | `isParagonLegal` in `lib/formats.ts` | `pool-legality` |

The builder runs its own copy of these (`app/decklist/card-search/utils/deckValidation.ts`) for the requirements strip and
for the moment before the server answers. Both count with `lib/paragons.ts`.

## Brigade requirements

Each Paragon has four: a good brigade, a pair of good brigades, an evil brigade, a pair of evil brigades. Moses needs 10
White, 8 Clay or Gold, 9 Brown, 7 Gray or Pale Green.

- They are minimums, counted over the main deck and Reserve together.
- A card counts toward every requirement it matches, but once toward each. A Clay and Gold Hero is one card for "Clay or Gold".
- A rainbow card is all 7 good brigades or all 6 evil ones. Red, Teal and evil Gold do not exist in this format.
- A two-sided card, "Green (Pale Green)", counts for both sides. The rules don't name this case; it is our reading.

## The Paragons

`lib/paragons.ts` is the list: 70 Paragons, kept by hand, read off the card images. For a new release, change the numbers
there and replace the images in `public/paragons/` (WebP, 1400x1000, named for the Paragon).

- `Abishai.webp` and `Claudia.webp` are for saved decks that still name them. Both left the format in December 2026.
- The `Paragon <Name>.png` files are the old art, used by two published articles. Nothing in the code loads them.

## Play

The shared Soul Deck is 21 Lost Souls, never part of a player's deck. Online play is two players; the rules allow up to five.
