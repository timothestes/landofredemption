# Card Sets: a Sets page and a Set filter

**Date:** 2026-12-13 · **Status:** approved by Tim in conversation

## Why

Newer players want to see cards by set, and today they can't find sets unless they already know a set's name or code to type ("eot", "roots 2"). The builder has a "Set Name" search field and Sort → Set, but nothing lists the sets. And the builder opens on Limited, which hides every card outside rotation, so typing "Women" or "Main" shows zero cards.

## Goals

- A player who doesn't know the sets can see them all and open any one in the deck builder.
- Sets are easy to stumble on: the nav, the home page, the footer, the builder's filters, and every card's set name.
- A newcomer who wants to own a set can buy it from YTG in one quiet click.

## Non-goals

- No per-set landing page with its own card grid (the builder already shows cards; a tile links there).
- No set details (card counts, legality badges, descriptions). Tim: "just have an icon representing each set".
- No live YTG stock or prices on the page.

## Anti-goals

- The Decks menu getting more cluttered (Tim's concern). It ends up shorter than today.
- A set link that lands on an empty result because of the Limited default.

## Approaches considered

1. **Set button in the builder only.** Cheapest, but nobody finds it unless they're already in the builder's filters.
2. **Sets page only.** Welcoming and findable, but the builder still has no way to pick a set.
3. **Both (picked by Tim).** The page is for browsing, the builder's Set filter is for building, and the page's tiles open the builder with that filter set.

## Design

### The set list: `lib/cards/sets.ts`

One curated, ordered list `CARD_SETS`, newest first, Promos and Fundraiser last. Each entry: `slug` (URL key, e.g. `end-of-times`), `name`, `officialSets` (the catalog `officialSet` values it covers), `yearCode` (the `SET_YEARS` key its year comes from; absent for Promo and Fundraiser), `picture`, and `ytg` (a YTG product handle, when YTG sells it).

Folding (my call, stated to Tim): an alternate-border printing, a K/L "1st Print", a Token set and `Promo2026` sit under their parent set. The builder's existing AB and 1st Print toggles decide which printing shows. Everything else stays its own entry, so Main and Main Unlimited are two entries (folding them would double every card). That gives about 41 entries from 50 catalog names.

A test fails when a catalog `officialSet` belongs to no entry (or to two), so a new set can't silently go missing. It also checks slugs are unique, every picture file exists, every `yearCode` is in `SET_YEARS`, and every card-picture `imgFile` is in the catalog.

The module imports no card data (it ships in the builder's client bundle).

### Pictures

Three kinds, in this order of preference:

- **icon**: the set symbol from YTG's "Complete Set" product image (24 symbols; YTG's "Original" symbol serves both Main and Main Unlimited). Black-and-white icons are stored as alpha masks and painted with the theme's text colour through CSS `mask-image`, so they read in both themes and turn green on hover. The three coloured icons (Gospel of Christ, Lineage of Christ, Roots) keep their colours on a see-through background.
- **photo**: YTG's pack or starter box photo when there's no icon (Times to Come, Israel's Inheritance, K and L Starters, I, J, I/J+).
- **card**: one card from the set, from the existing card image store (Roots 2, Promo, Fundraiser, 1st Edition and its Unlimited printing, 2nd Edition and Revised, 3rd Edition, 10th Anniversary).

Images are copied into `public/sets/` once, by `scripts/build-set-pictures.mjs` (a table of source URLs plus ImageMagick), not loaded from YTG's site at runtime, so a store edit can't break the page.

### Sets page: `/sets`

Public, static. Top nav, H1 "Card Sets" (Cinzel), one muted intro line, then sets grouped by decade (`2020s`, `2010s`, `2000s`, `1990s`, `Promos`) under the site's small-caps label with a hairline. No box per set (design system: structure from hairlines and spacing). Each set: the picture in a fixed square, the name, the year in tabular numbers; the whole block links to the builder. Below it, a muted "Buy at YTG ↗" text link to that set's YTG product page in a new tab, only where YTG sells it.

The builder link is `/decklist/card-search?set=<slug>&legality=Unlimited`.

Added to `sitemap.ts`.

### Card lists (added after the first review, Tim's ask)

A player on Discord wanted "a one or two page card list" for End of Times and Roots 2: numbered names in print order, nothing else. The builder's CSV had every column. So each set on `/sets` also gets a muted "Card list ↓" link beside "Buy at YTG ↗", which downloads `/sets/<slug>/card-list.txt`. The file is built statically, once per set:

- Title line: the set's name and year (no year for Promo and Fundraiser).
- One section per printing in the set (Times to Come and its Alternate Border each get one), headed by its card count.
- One line per card, `N. Name`, in the builder's default order. N is the printed number where the card has one (End of Times, including L1–L4), its place in the list otherwise.
- A name loses the tag that stands for its own set ("Isaiah's Call [T2C]" becomes "Isaiah's Call"; "[Psalm 1:4 - RR2]" becomes "[Psalm 1:4]"). That tag is the one that clearly dominates the printing's names: at least 3 uses and 3× the next. Where no tag dominates (10th Anniversary's G and H), every tag stays. A name that would then match another in its section keeps its tag.

### Deck builder Set filter

- New state `selectedSets: string[]` (slugs). A card passes when no set is selected or its `officialSet` is in any selected set (OR across sets, AND with every other filter).
- URL: `set=<slug>,<slug>` is written in browse mode and read on mount; unknown slugs are dropped.
- Filter panel: a **Set** row beside Rarity and Collection, so phones get it too (the toolbar row with Sort and CSV is desktop-only). It's a native select, grouped by decade, that adds the chosen set. Sets already picked are disabled in it. Beside it, an "All sets" link to `/sets` on the public builder (not in the Forge).
- Picking a set while Legality is Limited switches Legality to Unlimited, visibly, so old sets aren't empty. Other legality modes (Paragon, Banned) are deliberate and stay.
- Each picked set shows a chip "Set: End of Times ×" in the chip row. Reset Filters clears them.
- Sort stays as it is. Default sort is already print order within a set.

### Set names on cards become links

The card popup shows the set name (the mobile header and the desktop "Official Set" row). When it maps to a set in the list, it becomes a link to that set in the builder. Inside the builder it applies in place: reset filters, pick that one set, switch Limited to Unlimited, close the popup. Elsewhere (the public deck page, the bracket matchup view) it's a plain link to the builder URL.

### Navigation

- Decks menu: add **Card Sets**; remove **Deck Check PDF** and **Tier List Maker** (both stay under Resources → Deck Tools, and the builder has its own PDF button). Five items become four.
- Home page section index: add **Card Sets** ("Browse every set, newest first") after Deck Builder. Six items: two columns on phones, three on tablets, six in one divided row on desktop.
- Footer, Build column: add "Card sets".

## Left to the builder

Exact card picked for each card-picture set, the nav icon, chip colour, and the picture box size.
