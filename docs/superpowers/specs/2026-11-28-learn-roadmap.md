# Learn to Play: the course roadmap

The plan for every lesson after the first two, agreed with Tim (site owner) on 2026-11-28. Use it to pick and scope the next lesson. The outline is live on `/learn`: `COURSE` in `app/learn/lessons/registry.ts` lists all 13 places, and only the written ones can be played. A lesson's own handoff or design spec overrides this page once it exists.

## The shape

| Level | Lessons | Format |
|---|---|---|
| Beginner | 1 to 5 | Whole games, heavily scripted: every learner step allows exactly one move. Four Lost Souls, finished with Son of God (Tim, 2026-11-27: "for consistency sake ... should be to 4 again and we should use son of god to finish"). |
| Intermediate | 6 to 8 | Whole games with the guardrails loosening (Tim, 2026-11-27: "As more lessons are done, we'll turn off the guardrails more and more"). The learner chooses between moves; BaboonyTim reacts. |
| Advanced | 9 to 13 | Short drills, not whole games (Tim, 2026-11-28). One battle or one situation, a few minutes each. |

**Removal that isn't discard** (bounce, topdeck, underdeck, capture, convert) has no lesson of its own. Tim, 2026-11-28: "I think I'll introduce Removal that isn't discard throughout other lessons." The "Removal" line under each lesson below says where each kind first appears.

## Status

| # | Lesson | Level | Status |
|---|---|---|---|
| 1 | Your first game | Beginner | Built (`firstBattle/`) |
| 2 | Banding and negate | Beginner | Built (`bandAndNegate/`) |
| 3 | Interrupt and prevent | Beginner | Next to build |
| 4 | Dominants | Beginner | Planned |
| 5 | Lost Souls | Beginner | Planned; needs Lost Souls with abilities |
| 6 | Protect | Intermediate | Planned |
| 7 | Fortresses, Artifacts and the Reserve | Intermediate | Planned |
| 8 | Picking your fight | Intermediate | Planned |
| 9 | Mass banding | Advanced drill | Planned; needs a band-to-many card |
| 10 | Star abilities | Advanced drill | Planned; needs star cards |
| 11 | Toss | Advanced drill | Planned; needs toss cards |
| 12 | Sites | Advanced drill | Planned; needs a Site |
| 13 | Building a deck | Advanced | Planned; not a table lesson |

A fifth batch of Beginnings cards was started on 2026-11-28 to fill the "needs" column (branch `feat/beginnings-advanced-cards`, seeded into the Forge set). Check the Forge before writing a lesson that depends on it.

## The lessons

Card names are from the Beginnings Forge set as of 2026-11-28. Tim renames and archives cards freely: check the Forge (`forge_cards`, set `14ccbbd3-5544-4dc1-9dde-51ae77f1f7de`) and `make pull-beginnings` before scripting.

### 3. Interrupt and prevent (Beginner)
Teaches: interrupting a battle when losing, preventing a card before it lands, and what "cannot be negated / prevented / interrupted" means.
Cards: Trumpets and Torches, Counsel of Abigail (interrupt, may play a good Enhancement); Philistine Chariots, Egyptian Chariots (interrupt, draw 2, may play an Evil Enhancement); Prayer at Mizpeh, Jashobeam's Spear (prevent); Make Bricks, Mimicking Miracles (cannot be prevented); Dedication of Samuel (cannot be negated).
Removal: **bounce** (Displeased Philistines: interrupt the battle, bounce 2 heroes).
Note: lesson 2's handoff has a "Lesson 3" section with constraints already agreed.

### 4. Dominants (Beginner)
Teaches: Dominants can be played by either player at almost any time (check REG 11.1 for the exceptions before scripting), and when to hold Son of God.
Cards: Son of God, Angel of the Lord (met in lesson 2), Christian Martyr (discard a Hero), New Jerusalem (copy the last good Dominant), Harvest Time.
Removal: **underdeck** (Pillar of Fire on an evil non-character; Burial on Lost Souls).

### 5. Lost Souls (Beginner)
Teaches: bringing Lost Souls out of a deck, guarding them from rescue, and souls with their own abilities.
Cards: Samuel (play a Lost Soul from the opponent's deck), Wool Fleece (play a Lost Soul from a deck), Harvest Time (Lost Soul tokens); the new ability souls from batch five.
Removal: **capture** (Sold into Egypt: capture your own Hero to protect Lost Souls) and **convert** (Priests of Dagon).

### 6. Protect (Intermediate)
Teaches: protect from harm, protect from a kind of card or a lone Hero, and the ways around it: banding, "regardless of protect abilities", negating the protect.
Cards: Philistine Charioteers, Egyptian Charioteers (protected while an evil weapon is in battle); Pharaoh, Hard Hearted (protected from lone heroes, so band); Wisdom, Bravery of David (protect your Heroes until end of turn); Wall of Protection; Goliath's Armor; Five Smooth Stones (regardless of protect abilities). Immune or ignore cards from batch five, if they fit.
Removal: **capture** again (Captain Potiphar).

### 7. Fortresses, Artifacts and the Reserve (Intermediate)
Teaches: the preparation phase, one active Artifact, Fortresses that hold or help characters, and taking cards from the Reserve.
Cards: Storehouse, Tent of Meeting, Judge's Seat, Potter's Field, Wall of Protection, Pharaoh's Throne Room, Philistine Outpost; Altar of Dagon, David's Harp, Ark of the Covenant, Tables of the Law, Wool Fleece; Philistine Armor Bearer (take an Evil Weapon from Reserve).
Removal: **bounce** from the Reserve side (David's Staff: reserve this card to bounce a card).

### 8. Picking your fight (Intermediate)
Teaches: choosing which character blocks, withdrawing from battle, first strike, paralyze, banding to an opponent's Hero.
Cards: Ehud, the Benjamite (choose an Evil Character to block); King Achish, Egyptian Spears (withdraw); Shamgar's Oxgoad (first strike); Elhanan (paralyze); Barak (may band to opponent's Hero).
Removal: **topdeck** (No Straw!, Lance).

### 9. Mass banding (Advanced drill)
One battle: a band of three or more against a single blocker, then the answers.
Cards: Gideon, Gideon's 300; batch five's band-to-many Enhancement. Answers already in the set: The Twelve-Fingered Giant (negate band abilities), King Achish (withdraw all but one Hero).

### 10. Star abilities (Advanced drill)
What a STAR ability is and when it can be used. Read the REG 11.1 entry before scripting; do not teach from memory.
Cards: batch five only.

### 11. Toss (Advanced drill)
Tossing a card and how it differs from discarding. REG 11.1 first.
Cards: batch five only.

### 12. Sites (Advanced drill)
Lost Souls kept in a Site, and how a Hero gets access to rescue them.
Cards: batch five's Site(s).

### 13. Building a deck (Advanced)
Putting together a first deck to play other people. Not a table game: it hands off to the deck builder (`/decklist/card-search`) and the Deck Building Rules (`DOCS.deckBuildingRules` in `lib/resources.ts`). Beginnings cards are not in the card catalog, so this lesson has to use real cards or starter decks. Shape still open.

## Cards the set still lacks after batch five

From the survey on 2026-11-28, not yet asked for: Curses and Covenants, heal, a card that looks at or discards from the opponent's hand. None is needed by lessons 3 to 13 as planned.

Flagged to Tim, unanswered: Sling, David's Staff and Five Smooth Stones carry the Warrior class where a Weapon might be meant.

## What the table needs before the later levels

- **Intermediate (6 to 8):** a step that accepts any of several moves and branches on the choice. Lesson 2 has a start (`anyOf` expectations, `DoStep.notThisCard`), but no branching script.
- **Advanced drills (9 to 12):** starting a lesson from a board already set up mid-game, instead of a shuffle and a deal.
