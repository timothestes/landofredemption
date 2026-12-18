# Organize: fixed spots, play order, token piles

**Date:** 2026-12-17 · **Size:** small change · **Approved by Tim:** "Yes, get it done" (12/17)
**Builds on:** `2026-12-13-organize-territory-design.md` (#886, #889)

## Why

Tim: "Cards move around randomly as I put more and more stuff down. Don't we
have a consistent place to put artifacts and fortresses? And for multiple
hero/evil character tokens that are created, we don't have to lay them out
one by one, we can stack them in a pile."

Pressing Organize again after playing more cards reshuffles the table:

1. The Artifact pile takes the top row when there is no Fortress, so the
   first Fortress pushes it down.
2. When rows don't fit, every row slides up to overlap, and the Fortresses and
   pile slide with them.
3. When Territory gets full (phones especially) everything switches to one
   sideways row, and the Fortresses and pile go wherever its end falls.
4. Cards are sorted by brigade, so a new Hero lands mid-row and pushes the
   rest along.
5. Every token takes its own spot.

## What (as approved)

- **Fortresses, Sites, Cities:** top-right corner of Territory, side by side
  going left. The first one played keeps the corner; later ones go to its left.
- **Artifact pile:** directly under the Fortress row, flush right, in the same
  spot whether there is a Fortress or not. Not the bottom-right corner: the
  Organize button sits there.
- Neither moves when characters are added or when the characters' rows have to
  overlap. Only the cards on the left squeeze.
- **Phone (Territory about one card tall):** the Fortresses and pile sit at the
  right end of the single row (pile at the corner, Fortresses to its left);
  characters overlap to their left.
- **Order:** cards keep the order they are in; new cards go at the end of their
  row. This replaces the deck builder's brigade order. Online that order is
  `zoneIndex`, so a card dragged around counts as new and goes to the end;
  Goldfish uses its Territory list order, which moves append to.
- **Token piles:** tokens with the same name stack in one pile at the first
  one's place in their row, each peeking out 15% of a card width (like the
  Artifact pile) so they can be counted and hovered. A token with a card
  attached keeps its own spot. Real cards never pile.
- Both Organize buttons (yours, your opponent's) and the lesson auto-tidy use
  the new layout, in Goldfish and online.

## Approaches

1. **Change the one pure layout (chosen).** Everything above lives in
   `app/shared/layout/territoryArrange.ts`; the callers only need to pass cards
   in play order plus `isToken`. Online already sends the layout with
   `move_cards_batch`. No SpacetimeDB change.
2. Snap cards into place automatically on every drop: a different feature
   (fights manual placement), and Tim asked about the button.
3. Keep the brigade sort and only pin the right block: leaves cause 4 (new
   cards shuffle the row).

## Calls left to the builder (mine)

- The right block is a column; the characters' rows end short of it at every
  height (they no longer run full width below it). The column is at most half
  of Territory's width; a Fortress or Artifact row wider than that overlaps
  sideways toward the corner, the corner card staying put.
- Two block rows or one is decided by Territory's height alone (with bare
  cards, the Fortress row must keep a fifth of a card showing above the pile),
  never by how many characters there are or what a Fortress holds, so the
  block never jumps between the two.
- A face-down card still holding something (a flipped warrior keeps its
  weapon) sits beside the pile, not in it, so its footprint fits.
- Known, not fixed: a weapon taken off its warrior keeps its old place in the
  order (online `detach_card` keeps its zoneIndex), so the next Organize puts
  it near the front of its row rather than at the end. Fixing it needs a
  module change.
- On a phone, each face-down card added widens the pile by 15% of a card, so
  the Fortresses to its left shift by that much.
- Inside the pile, face-down cards keep play order, newest just under the top
  card; the pile grows to the left. With several face-up Artifacts the newest
  plain one tops the pile (as today) and the others sit to its left in play
  order. These keep the layout a fixed point: laying out a laid-out Territory
  changes nothing, which the lesson auto-tidy relies on.
- A temple's attached Artifact (drawn down-right) makes the Fortress row
  taller, so the pile sits that much lower while it is there.
- Paint order: each section in play order, so layout → paint order → layout
  is stable.
- The brigade/alignment/strength/toughness/reference inputs, used only by the
  old sort, are removed from the layout's input.

## Not in this change

- Tokens with counters or notes still pile; nothing marks them out.
- A Fortress's held cards tucked behind it (no Fortress-holds link yet).
