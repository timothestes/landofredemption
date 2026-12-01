---
name: release-forge-set
description: >
  Use when a Forge set, or more cards of one, is about to go public in the card catalog or
  has just been promoted: "release End of Times", "promote the Judges set", "the designers
  sent the print files", "the set is out, what's left?", "promote says 0 cards to release",
  a card missing after release, or follow-up PRs for a newly released set (catalog
  snapshot, abilities, scan cues, artists, YTG import, announcement article).
---

# Releasing a Forge set

The Promote page (`/forge/sets/<setId>/promote`) does the release itself in about five
minutes. Everything around it goes wrong when card data is missing before Promote, an
agent writes to prod while Tim is clicking, or follow-up PRs merge in the wrong order.
This skill is the order of work, in three phases: before, release day, after.

## Rules for agents

1. **One writer at a time.** While Tim is on the Promote page, you only read. If a fix
   needs writes, ask Tim to leave the page, make them, tell him they're done, and he
   re-runs the preflight.
2. **Never change `forge_sets.status` or `forge_public_releases.status` with SQL** unless
   Tim says yes to that exact statement. If it looks necessary, a default was wrong.
3. **Bulk prod writes** (many cards, many overrides): show Tim the list, get one yes,
   write, then confirm with a `select count(*)`. If the permission classifier blocks a
   write, stop and tell Tim. Don't route around it.
4. **Use the app's own paths** (Forge import with *Overwrite existing cards*, the Cards
   tab bulk bar, `/admin/catalog`, `/admin/cards`) over hand-written inserts, so the change
   shows in history.

## 1. Before release (when the print files arrive, days ahead)

You do the checks. Writes happen with Tim's yes (rule 3).

1. **Every printed card is in the Forge set.** List the print zip:
   `unzip -Z1 "<zip>" | grep -v __MACOSX | grep -vi foil`. Each numbered face (`001-…` to
   the last number, `L1-…` Legacy reprints, a second file for an alternate art such as
   `148-Alpha-and-Omega-UR.png`) needs one non-archived Forge card. File names give the
   number, `-UR`, the L series and foils. They do NOT say Common vs Rare, and their
   spellings are unreliable, so check near-misses before calling a card missing.
2. **No clashes with public card names.** Check every title against `CARDS`
   (`lib/cards/lookup.ts`) now; the preflight only checks cards already marked final. Rename
   a clash in the Forge to `Name [CODE]`, the style newer sets use. The preflight's
   one-click rename offers `Name (CODE)`; don't use it.
3. **Rarity, artist and printed number on every card.** Import the designers' sheet at
   `/forge/import?set=<setId>` with **Overwrite existing cards** ticked. Columns: Rarity,
   Artist, `#`. Rows match cards by exact title, so the preview must show **zero new
   cards**; a new row means a title differs and would create a duplicate. Rarity values:
   Common, Uncommon, Rare, Ultra Rare, Promo, and Legacy Rare for Legacy reprints (typed
   in the sheet; the editor's dropdown doesn't list it). If the sheet lacks a column, ask
   Tim. Reading values off card images is a last resort.
4. **Release, then mark final.** The import only changes drafts. On the Cards tab, select
   all → **Release** the drafts → **Mark final**. Mark final makes the last *released*
   version final, so Release must come first. Do this in phase 1, not on release day.
5. **Note alternate arts and reprinted Dominants.** Each needs a same-card group after
   release (phase 3).

## 2. Release day (Tim drives, agents read)

1. Promote page: set code + official set name → **Run preflight**.
2. Read every preflight line:
   - Cards not final, or final cards whose newer edits won't ship → **Release latest and
     mark final** on the Promote page (it releases each draft and marks it final).
   - No rarity, or other grouped warnings → back to phase 1 step 3 (rule 1's hand-off),
     then re-run.
   - **Close the set** should be unticked; check after every re-run. A closed set refuses
     new cards and has no reopen button. Close it on a later wave, once nothing is missing.
3. Promote → image audit and crops → **Process + publish** → **Deploy the catalog** →
   **Verify live** (passes once the new deployment is serving, a few minutes) →
   **Migrate decks**. Take every wave all the way to *Release complete*: any wave short
   of it blocks that set's next wave.

## 3. After release (one session, in this order)

Work in a worktree off `origin/main` (repo CLAUDE.md: copy `node_modules` and `.env.local`).

1. **Catalog snapshot PR first, merged before any other release PR.** Prod builds fetch
   released cards from Supabase, but tests, CI, worktrees and the SpacetimeDB module read
   the committed snapshot, so abilities or sort PRs opened earlier need stand-in fixtures
   and break CI when stacked.
   - `make pull-forge-releases`
   - `make pull-card-overrides`
   - `make update-scan-cues` (paid API, cents; only builds missing cues)
   - `node scripts/generate-deck-search-abilities.mjs <scratchpad>/review.json`, then read
     the new set's flagged clauses, add hand entries for words the generator doesn't
     know, and rerun.
   - `npx vitest run`. Expected reds and their fixes:

     | Red test | Fix |
     |---|---|
     | scan cue coverage | `make update-scan-cues` |
     | artist coverage under 99% | set the missing artists in `/admin/catalog`, re-run `make pull-card-overrides` |
     | stem-index card count bound | raise it by new printings minus reprints; if a reprint didn't join its older card's group, find out why |
     | `deckSearchCounts` fixture | the generator run above |
2. **Then, each as its own PR on main:** right-click abilities (`add-card-ability`
   skill); print order (filter the deck builder to the set and compare *Default* sort and
   *Group by Set* with the printed numbers).
3. **Same-card groups** for alternate arts and reprinted Dominants: `/admin/cards`.
4. **YTG store:** `/admin/ytg/import` → choose the set → preview. Look for titles that
   still contain brackets, or one bare title shared by variants. **Before importing,** add a
   `set_aliases` row (SQL), even when YTG uses the set's own code (EoT → EoT). Without one,
   the import's matching run marks every card it can't match yet `no_price_exists`, and
   later runs never overwrite that. 40 End of Times cards had no YTG link until 12/01
   because of this. Then check every card links: `card_price_mappings` for the set is all
   `auto_matched`/`manual`, and `card_prices` has a row for each card. Updates send the
   product status you pick, so pick the status the products have now (DRAFT until YTG
   publishes them); a changed title renames the live product and changes its URL.
5. **The Release complete panel's follow-ups:** the Paragon decision
   (`PARAGON_EXCLUDED_SETS` in `lib/formats.ts`; recent sets are Paragon-legal) and
   `UNSOLD_SETS` in `lib/pricing/helpers.ts` if YTG won't sell singles.
6. **Announcement article** in `/admin/posts`: draft it, Tim reads it, he publishes.

## Fixing a released set

| Problem | Fix |
|---|---|
| Wrong text, rarity or artist | A catalog override in `/admin/catalog`, then a `make pull-card-overrides` PR. It's live after that deploys. Never reopen and re-release a card. |
| A printed card is missing, set open | Add it in the Forge (release, mark final), promote it as a new wave, take it to *Release complete*, then a snapshot PR. |
| A printed card is missing, set closed | Ask Tim. With his yes to the exact statement, reopen: `update forge_sets set status = 'open' where id = '<setId>' and status = 'released'`. Then as above; the new wave's Close the set box re-closes it if he wants. |
| Deck builder order differs from the printed numbers | Compare with the printed number on the card image (bottom-left corner). Collect several same-strength pairs before writing any ordering rule. |

## Common mistakes

| Mistake | What it cost on End of Times |
|---|---|
| Card data entered on release day | 151 rarities and 147 artists read off card images while Tim waited |
| Agent writing to prod while Tim promoted | three cards froze with a spelling the session was about to undo |
| Set closed on the first wave | the missed alternate-art card needed a raw-SQL reopen |
| Abilities PR before the snapshot PR | stand-in test, stacked PR, red CI, admin merge |
| An ordering rule built from one pair of cards | a September rule, misread, shipped wrong order until a player caught it |
