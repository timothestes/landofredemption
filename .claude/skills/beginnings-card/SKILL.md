---
name: beginnings-card
description: >
  Use when asked to add, make or seed new cards in the Beginnings Forge set (the Learn to
  Play teaching cards BaboonyTim's lessons use): "more blue cards in Beginnings", "add a
  Lost Soul to Beginnings", "we need an evil weapon for the Egyptians", a new teaching card
  for a lesson, or new art for a Beginnings card. Not for editing a card already in the set
  (that happens in the Forge Studio) or for real catalog cards.
---

# New Beginnings cards

Beginnings is a private Forge set (slug `beginnings`, owned by the `baboonytim` Forge
member). Each card is cut from the art of an old printed card, given a Beginnings name,
stats and KJV verse, and seeded into the Forge as a **draft**. From then on the Forge copy
is the source of truth: the owner renames, archives and writes abilities there by hand.
`scripts/learn/beginnings/cards.json` is only the seed list.

Seeding writes to the **live** database and the private Forge blob store. A request to add
cards is the go-ahead for that; nothing else in this skill needs asking.

## The set's rules

| Rule | Detail |
|---|---|
| Brigades | Gold = Judges, Purple = David's mighty men, Blue = Genesis heroes (patriarchs, Joseph, Noah...). Black = Philistines, including Genesis's Philistines of Gerar (Abimelech, Phicol, the herdsmen of Gerar). Pale Green = Egyptians, including Genesis's (Potiphar, Pharaoh's butler and baker). Brown = the patriarchs' other enemies: Edomites (Esau, his Hittite wives), Syrians (Laban), Canaanites (Hamor), Cain's line, Nimrod and Babel. Gray = the Gospel-era rulers and their men (the Herods, Romans). Never Red or evil Gold. The brigade find-art prints is the real card's; ignore it and place a card by its story. |
| Abilities | None unless the request gives the text. The owner writes them in the Forge. Never "immune" or "ignore", even when the request uses them: write protect or withdraw instead (Sibbechai is "Protected from giants.", Egyptian Guards "Withdraw all gold Heroes in battle."). The owner's rule, 2026-12-02. |
| Art | From a catalog printing, and not art the set already uses. No J.J. Tissot (find-art.ts hides it). No AI art. No source scan whose credit line (bottom right) says © 2024 or © 2026: those carry a faint "Cactus Game Design" watermark across the art; `--grid` enlarges one scan enough to read it. (Your own renders always say © 2026; that is the Forge frame, not a problem.) No rules text, stat badge, icon or title inside the crop. |
| Beginner-safe | Skip art or verses about murder, a body on the ground, drowning, or sex (Shechem, Lot's daughters, Moab). |
| Names | Must print `ok` in check-names.ts; `ABILITIES` means the play table would give the card a real card's right-click abilities. Rename it (Numerous as the Stars became Count the Stars). |
| Verse | KJV text from kjv.ts, never from memory. It prints the set's form: "Lord" for LORD, straight apostrophes, "..." where the verse stops mid-sentence. |
| Stats | Heroes and Evil Characters 2/2 to 12/12, Enhancements 0 to 6 a side. Compare with cards of the same type and brigade (step 1) and fill what they lack: an attacker has strength above toughness (Hero Judah 9/7), a blocker the reverse (Evil Character Laban 6/12). A weapon gets `"class": ["Weapon"]`. |

## Steps

Work in your own worktree (CLAUDE.md), with `node_modules` cloned and `.env.local` copied
in. Commands below run from the worktree root; `$SCANS` is a scratch folder for the scan
cache, `$OUT` one for images. Create both before the first command.

**1. See what the set holds now.** The Forge differs from cards.json (renames, archives):

```sql
select title, working_snapshot->'brigades' b, working_snapshot->'cardType' t,
       working_snapshot->>'strength' s, working_snapshot->>'toughness' tg
from forge_cards where status <> 'archived'
  and set_id = (select id from forge_sets where slug = 'beginnings')
order by created_at;
```

And the art already used: `grep -o '"imgFile": "[^"]*"' scripts/learn/beginnings/cards.json`.

**2. Find art.** Search the catalog, then look at candidates on one sheet (up to 18).
`--type` matches the printed type: `Hero`, `Evil Character`, `GE`, `EE`, `Lost Soul`...

```bash
npx tsx --tsconfig scripts/learn/tsconfig.json scripts/learn/beginnings/find-art.ts --ref "^Genesis" --type "Evil Character"
npx tsx --env-file=.env.local --tsconfig scripts/learn/tsconfig.json scripts/learn/beginnings/art-sheet.ts --scans $SCANS --out $OUT/sheet.png "Cain_(CoW)" "017-Tubal-cain"
```

Read the sheet. When a printing has rules text across its art (most 1990s cards with an
ability), try that card's later printings (LoC, `LR..`, IR, FoM, `(Promo)`): they usually
print the same art clean.

**3. Place each crop.** `--grid` shows the scan in scan pixels with a magenta box for
`imgFile@x,y,w` (h follows from the art window's shape):

```bash
npx tsx --env-file=.env.local --tsconfig scripts/learn/tsconfig.json scripts/learn/beginnings/art-sheet.ts --scans $SCANS --out $OUT/grid.png --grid "Cain_(CoW)@80,68,238"
```

The grid's labels are scan pixels. The box must clear the stat badge (top left, to about
x 86, y 70), brigade/class icons under it, the title, the text box, and the frame.
h = w × 0.914, so the widest box that starts at y and ends above the text box at b is
(b − y) ÷ 0.914. When a head sits under the badge's height, start the crop right of the
badge (x about 88) and take a narrower box. Re-run until the box is right, then copy the
printed `crop`.

- `whole` is the full picture the Studio crop tool starts from: the art window, or for a
  full-art card the area between the icons and the text box. Copy it from an entry whose
  imgFile has the same frame, and check it on the grid, which wins when they disagree
  (scans of one frame sit a few pixels apart). Typical: CoW `{26,46,290,262}`; LoC, IR and
  2023 Roots `{28,48,290,259}`; FoM `{28,43,293,264}`; full-art LoC `LR..`
  `{10,46,325,280}`; 1995-style frames (UL, Wo, Pa, F) `{31,48,283,300}` or so, down to
  the scroll.
- `"keyline": false` for any scan without a thin white or cream line round the art (CoW,
  LoC, Roots, FoM, promos). Leave it out for 1995-style frames that have one (Unlimited,
  Women, Patriarchs, Faith of Our Fathers).

**4. Names and verses.**

```bash
npx tsx --tsconfig scripts/learn/tsconfig.json scripts/learn/beginnings/check-names.ts "Count the Stars" "Esau's Bow"
npx tsx --env-file=.env.local scripts/learn/beginnings/kjv.ts GEN.15.5 GEN.27.3
```

check-names prints `ok`, `ok catalog-name` (a real card shares the name: fine) or
`ABILITIES` (rename).

**5. Add entries to cards.json** in its compact style, before the closing `]`:

```json
  {
    "key": "esaus-bow",
    "source": { "imgFile": "Bow_and_Arrow_(Gray)_(UL)", "crop": { "x": 35, "y": 77, "w": 275, "h": 251 }, "whole": { "x": 31, "y": 46, "w": 283, "h": 318 } },
    "data": {
      "name": "Esau's Bow", "cardType": ["EE"], "alignment": "Evil", "brigades": ["Brown"],
      "strength": 4, "toughness": 1, "class": ["Weapon"], "reference": "Genesis 27:3",
      "scripture": "Now therefore take, I pray thee, thy weapons, thy quiver and thy bow, and go out to the field, and take me some venison...",
      "artistCredit": "Scott Sava"
    }
  }
```

`cardType` is one of Hero, EvilCharacter, GE, EE, LostSoul, Dominant, Artifact, Fortress,
Site. `identifiers` is optional, short and plain (Judge, Philistine, Egyptian, Son of
Jacob, Hittite). `artistCredit` is find-art's artist column. Ability text, when given,
goes in `rawText`. The key is the name in kebab case and must be new.

**6. Render every new card and look at each one.**

```bash
npx tsx --tsconfig scripts/learn/tsconfig.json scripts/learn/beginnings/render.ts --cards scripts/learn/beginnings/cards.json --scans $SCANS --fonts /Users/timestes/projects/redemption-tournament-tracker/tmp --out $OUT/render --only esaus-bow,cain
npx tsx --env-file=.env.local --tsconfig scripts/learn/tsconfig.json scripts/learn/beginnings/art-sheet.ts --scans $SCANS --out $OUT/renders.png $OUT/render/esaus-bow.jpg $OUT/render/cain.jpg
```

Fix any card whose crop cuts a head, shows a frame edge or badge, or is too soft to read;
try other art rather than accepting a bad one. (A shield on a weapon is the Forge's own
class icon, not leftover art.)

**7. Seed.** Owner id: `select user_id from playtest_members where display_name = 'baboonytim'`.
Dry run first, then the same command with `--apply`. Always pass `--only` with exactly the
new keys: without it the script re-adds every card the owner has renamed.

```bash
npx tsx --env-file=.env.local --tsconfig scripts/learn/tsconfig.json scripts/learn/beginnings/seed.ts --owner-id <id> --scans $SCANS --only esaus-bow,cain
```

Run step 1's query again to confirm the new rows.

**8. PR** with the cards.json entries (stage only that file and anything else you changed).
The cards are already live in the Forge; the PR keeps the seed list in step with it. Run
`make pull-beginnings` only when a lesson uses one of the new cards.

## Report back

List each card as name, brigade, type, stats, art source and artist, then what you chose
that the owner may want to change: names you invented, renames forced by check-names,
any art you were unsure about.
