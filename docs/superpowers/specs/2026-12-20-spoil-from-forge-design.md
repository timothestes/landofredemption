# Spoil cards from a Forge set

Approved by Tim 2026-12-20 ("go").

## Why

Spoilers were uploaded one image at a time, with name and number typed by hand. Every
card of an upcoming set already sits in the Forge with a finished image, a name and
(usually) a printed number. Spoiling should be picking cards, not re-entering them.

## Goals / non-goals

- Goal: on /admin/spoilers, choose a Forge set, tick cards, press Spoil. Cards land on
  /spoilers with the right name, number and image.
- Goal: a card can't be spoiled twice; spoiled cards show as such in the picker.
- Goal: a future spoil date still hides cards until that day (existing RLS), so reveals
  can be scheduled.
- Non-goal: automatic daily reveals, editing the Forge, changing the public page.
- Anti-goal: widening who can see Forge cards. The picker reads under the caller's own
  RLS and needs Forge elder access on top of the Spoilers permission.

## Approaches

1. **A box on /admin/spoilers (chosen).** Spoilers are managed there and the
   `manage_spoilers` permission already gates it.
2. A Spoil action on the Forge set's Cards tab bulk bar. Closer to the designers, but
   that page is gated by Forge roles, not the Spoilers permission, and spoiler
   management would live in two places.
3. A script only. Not "easy" for repeat use.

## Design

- `spoilers.forge_card_id` (migration 143), unique when set, `on delete set null`.
- Image: the card's released version's finished image (what playtesters see), else the
  working one. It is copied into the public `spoiler-images/` folder, because deleting a
  spoiler deletes its image file. Forge images are private.
- Name: the Forge title without the catalog's trailing bracket, keeping only the words that
  tell printings apart (`The Depraved [Gray - EoT]` → `The Depraved [Gray]`; set codes,
  bare numbers and verse references go). Matches how the hand-uploaded spoilers were named.
- Number: the catalog release's number, else the version's, else the draft's.
  `sort_order` follows it (L-series after the numbered cards), so same-day spoilers list
  in printed order.
- Set name on the page: the official set name once released, else the Forge set name;
  editable before spoiling.
- The client sends 10 cards per server call and shows progress.

## End of Times (done 2026-12-20)

The 101 hand-uploaded End of Times rows were deleted (backed up first; their image files
were left in Blob), and all 152 cards were spoiled through the picker, dated 2026-12-20.
