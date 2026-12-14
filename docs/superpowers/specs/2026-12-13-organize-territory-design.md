# Organize Territory button

**Date:** 2026-12-13 · **Size:** small change · **Approved by Tim:** "that works" (12/13)

## Why

Territory is free-form: cards stay wherever they were dropped or wherever a
search/browse move stacked them. After a few turns it is a pile (Tim's
screenshot: 22 cards fanned on top of each other in Goldfish). One click
should tidy it.

## What

A small **Organize** button in the bottom-right corner of the player's own
Territory. One click lays every Territory card out:

- **Groups, in order:** Characters (Heroes, Evil Characters, and any dual
  type with a character part) → Fortresses / Sites / Cities → Artifacts /
  Covenants / Curses → everything else (enhancements, Dominants, tokens…) →
  **face-down cards last**, unsorted (sorting them by type would leak what
  they are to the opponent online).
- **Inside a group:** the deck builder's default card order
  (`compareCardsDefault`), so copies and same-brigade cards sit together.
- **Spacing:** cards flow left to right edge to edge with a small gap; a
  group starts on the current row if the whole group fits, otherwise on a new
  row; a group longer than a row carries on in the current row and wraps (a
  fresh row would only leave the current one short — seen on a phone with a
  61-card Territory). If the rows are taller than
  Territory, rows overlap with each upper row's top strip (name, icons,
  stats) still showing — the "Spread Deck" convention. If that strip would be
  under a fifth of a card (online phone layout: Territory barely one card
  tall), everything goes in one row overlapping sideways instead.
- **Battle band open (online):** laid out against Territory's idle height at
  full card size, so the existing battle-band card shrink applies to it like
  any other spread.
- **Weapons** stay attached: a warrior's slot reserves room up-left for its
  weapon, so the weapon still peeks out from behind it.
- **Scope:** Territory only (never the battle band, Land of Bondage, or the
  opponent's side). Goldfish: one Undo restores the old spots.
- **Where:** Goldfish and online games (`/play`). Hidden for spectators, in
  Learn-to-Play lessons, and when Territory is empty.

## Approaches considered

1. **Shared pure layout + each mode applies it (chosen).** One pure function
   in `app/shared/layout/territoryArrange.ts` returns ordered ids + top-left
   positions in virtual px. Goldfish applies them with a new reducer action
   (positions + paint order, one history entry). Online converts to the
   0–1 DB positions with `toDbPos` and sends the existing
   `move_cards_batch` reducer with `toZone: 'territory'` — a same-zone
   reposition already keeps attachments, assigns ascending `zoneIndex` in
   the order sent (paint order), skips the zone-change log, and the client
   already glides territory reflows. **No SpacetimeDB module change.**
2. Reuse `computeDeckSpreadLayout` as is: column-per-type stacks built for a
   40+ card deck; for a 5–20 card Territory it buries most of each card.
3. A new SpacetimeDB reducer that arranges server-side: needs card sizes and
   zone rects the server does not know, plus a module republish. No gain.

## Calls left to the builder (mine)

- Button: lucide `LayoutGrid` icon + "Organize" in the toolbar's Cinzel
  label style, `title="Organize Territory"`; 44px tall on touch. HTML overlay
  placed with `virtualToScreen`, so it follows the phone camera.
- Group gap ≈ 0.4 card width; card gap 6 virtual px; Territory's top 24px
  (label strip) left clear.
- No keyboard shortcut.
