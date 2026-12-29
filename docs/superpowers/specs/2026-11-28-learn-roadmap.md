# Learn to Play: the course roadmap

The plan for every lesson after the first two, agreed with Tim (site owner) on 2026-11-28. Use it to pick and scope the next lesson. The outline is live on `/learn`: `COURSE` in `app/learn/lessons/registry.ts` lists all 14 places, and only the written ones can be played. A lesson's own handoff or design spec overrides this page once it exists.

## The shape

| Level | Lessons | Format |
|---|---|---|
| Beginner | 1 to 5 | Whole games, heavily scripted: every learner step allows exactly one move. Four Lost Souls, finished with Son of God (Tim, 2026-11-27: "for consistency sake ... should be to 4 again and we should use son of god to finish"). Lesson 6, the first Intermediate lesson, still plays to four; from lesson 7 it is five (next row). |
| Intermediate | 6 to 8 | Whole games with the guardrails loosening (Tim, 2026-11-27: "As more lessons are done, we'll turn off the guardrails more and more"). The learner chooses between moves; BaboonyTim reacts. From lesson 7 a game goes to five Lost Souls and finishes with Son of God, then New Jerusalem (Tim, 2026-12-08: "I don't need previous lessons to go to 5, I just meant this one and the ones following it"). |
| Advanced | 9 to 14 | Short drills, not whole games (Tim, 2026-11-28). One battle or one situation, a few minutes each. |

**Removal that isn't discard** (bounce, topdeck, underdeck, capture, convert, banish) has no lesson of its own. Tim, 2026-11-28: "I think I'll introduce Removal that isn't discard throughout other lessons." The "Removal" line under each lesson below says where each kind first appears.

**Protect and withdraw, never immune or ignore.** Tim, 2026-12-02: "DON'T USE IMMUNE OR IGNORE, just protect and withdraw." No Beginnings card and no lesson line says either word; `app/learn/lessons/__tests__/cards.test.ts` fails if one does. The two cards that did were reworded in the Forge that day: Sibbechai is "Protected from giants." and Egyptian Guards "Withdraw all gold Heroes in battle."

## Status

| # | Lesson | Level | Status |
|---|---|---|---|
| 1 | Your first game | Beginner | Built (`firstBattle/`) |
| 2 | Banding and negate | Beginner | Built (`bandAndNegate/`) |
| 3 | Interrupt and prevent | Beginner | Built (`interruptAndPrevent/`) |
| 4 | Dominants | Beginner | Built (`dominants/`) |
| 5 | Lost Souls | Beginner | Built (`lostSouls/`) |
| 6 | Protect | Intermediate | Built (`protect/`) |
| 7 | Fortresses, Artifacts and the Reserve | Intermediate | Built (`fortresses/`) |
| 8 | Picking your fight | Intermediate | Built (`pickingYourFight/`) |
| 9 | First strike and paralyze | Advanced drill | Built (`firstStrike/`) |
| 10 | Mass banding | Advanced drill | Built (`massBanding/`) |
| 11 | Star abilities | Advanced drill | Planned |
| 12 | Toss | Advanced drill | Planned |
| 13 | Sites | Advanced drill | Planned |
| 14 | Building a deck | Advanced | Planned; not a table lesson |

Every lesson from 3 to 13 now has its cards in the set. The last gaps (ability Lost Souls, star, mass banding, toss, Sites, protect from a kind of card, withdraw on a blocker) were filled by a fifth batch of 13 cards on 2026-11-28 (`scripts/learn/beginnings/cards.json`, commit 721cc19e, seeded into the Forge). None of the batch-five cards is in `cardNames.ts` yet, so `make pull-beginnings` does not fetch them until a lesson names them.

## The lessons

Card names are from the Beginnings Forge set as of 2026-11-28. Tim renames and archives cards freely: check the Forge (`forge_cards`, set `14ccbbd3-5544-4dc1-9dde-51ae77f1f7de`) and `make pull-beginnings` before scripting.

### 3. Interrupt and prevent (Beginner)
Teaches: interrupting a battle when losing, preventing a card before it lands, and what "cannot be negated / prevented / interrupted" means.
Cards: Trumpets and Torches, Counsel of Abigail (interrupt, may play a good Enhancement); Philistine Chariots, Egyptian Chariots (interrupt, draw 2, may play an Evil Enhancement); Prayer at Mizpeh, Jashobeam's Spear (prevent); Make Bricks, Mimicking Miracles (cannot be prevented); Dedication of Samuel (cannot be negated).
Removal: **bounce** (Displeased Philistines: interrupt the battle, bounce 2 heroes).
Note: lesson 2's handoff has a "Lesson 3" section with constraints already agreed.
Revised 2026-12-29 (more practice with negates, asked for by Tim): on turn 7 the learner picks which of three Evil Characters the Jawbone negates. Philistine Raiders is right; Servants of Achish and Philistine Archer each get a reply.

### 4. Dominants (Beginner)
Teaches: Dominants can be played by either player at almost any time (check REG 11.1 for the exceptions before scripting), and when to hold Son of God.
Cards: Son of God, Angel of the Lord (met in lesson 2), Christian Martyr (discard a Hero), New Jerusalem (copy the last good Dominant), Harvest Time.
Removal: **underdeck** (Pillar of Fire on an evil non-character; Burial on Lost Souls).
Built 2026-11-28 to its own design (`2026-11-28-learn-lesson-4-design.md`): Pillar of Fire, Christian Martyr, Angel of the Lord, Son of God and New Jerusalem. Revised the same day after Tim played it: blue Genesis heroes against brown Genesis foes, Action Priority before a Dominant on the other player's turn, and Burial, which buries the learner's own souls so a lost battle rescues nothing. Harvest Time was left for lesson 5.

### 5. Lost Souls (Beginner)
Teaches: bringing Lost Souls out of a deck, guarding them from rescue, and souls with their own abilities.
Cards: Samuel (play a Lost Soul from the opponent's deck), Wool Fleece (play a Lost Soul from a deck), Harvest Time (Lost Soul tokens); ability souls Lost Soul "Not by Might" (protected from Heroes with strength 7 or more; an enhancement does not raise a Hero's strength, REG 11.1 p. 105 and p. 113, so only an ability that increases strength could take a Hero to 7), Lost Soul "Hungry" (if put in play, may draw 1), Lost Soul "Alone" (protected from a lone Hero, so the learner must band).
Removal: **capture** (Sold into Egypt: capture your own Hero to protect Lost Souls) and **convert** (Priests of Dagon).
From lesson 4: Harvest Time, which the lesson table cannot act out until a script can create a Lost Soul token. Burial was taught in lesson 4 (turn 4, a lost battle with nothing to rescue); lesson 5 can bring it back as one way of guarding souls. Son of God rescues without a Hero or a battle, so a soul protected only from Heroes may be no guard against it; check the REG and say so in a line if it holds.
Built 2026-11-30 to its own design (`2026-11-30-learn-lesson-5-design.md`, signed off by the adversarial reviewer in Tim's place): Samuel, Not by Might, Hungry, Alone (with a band), Sold into Egypt (capture), Harvest Time (tokens, made by the table's own `spawn_lost_soul`) and Hardened against Son of God; ends 4-1. Left out: **convert** (Priests of Dagon) is not placed in any lesson yet; Wool Fleece belongs to lesson 7; Burial was not brought back.
Revised 2026-12-29 (more practice with negates): on turn 3 the learner plays Strength now and saves The Sword of Gideon, which negates Displeased Philistines; on turn 5 Jawbone of a Donkey negates the protection of Pharaoh, Hard Hearted.

### 6. Protect (Intermediate)
Teaches: protect from harm, protect from a kind of card or a lone Hero, and the ways around it: banding, "regardless of protect abilities", negating the protect.
Built 2026-12-02 to its own design (`2026-12-02-learn-lesson-6-design.md`, approved by Tim and signed off by a rules reviewer and a common-sense reviewer). The first lesson where the learner runs their own phases and makes the calls: choices, routes that rejoin the script, a catch on turn 1 and a trap on turn 3 that the table takes back. Five turns, ends 4 to 0-2 (the opponent's souls depend on the learner's blocks).
Revised 2026-12-29: two lines on turn 1 look back to lesson 5, where Pharaoh's protection was negated, and name both ways past it.
Cards, as built:
- Learner: Joab, Sibbechai (protected from giants: one line), Abishai; Loyalty of Jonathan (band past Pharaoh), Royal Parade, Shields of Gold, Bravery of David (protect your Heroes from harm), Five Smooth Stones (regardless of protect abilities); Son of God (the negate printing). Gray blockers, new for this lesson: Herod Archelaus (protected from lone heroes), Herod Agrippa (protected while more than one Hero is in battle), Prison Keepers (6 / 12), Roman Spearman (5 / 5).
- Opponent: Pharaoh, Hard Hearted (protected from lone heroes); Egyptian Charioteers and Make Bricks (underdeck a Hero, harm); Philistine Charioteers with Ishbibenob's Sword (protected from harm while an evil weapon is in battle); Caleb, Moses, Hands Held Up; Christian Martyr, never drawn, shown once as the evil example of harm.
Removal: **underdeck** again (Make Bricks, on the turn 3 trap).
Not in this lesson, and where it went:
- Goliath's Armor and Captain Potiphar's "protect from the next good card": ordering your enhancements, a good Advanced drill.
- Captain Potiphar's capture: lesson 5 taught capture.
- Wisdom: gold, and Bravery of David teaches the same thing in purple.
- Wall of Protection: a Fortress, a later lesson (lesson 7 left it out).
- Negating a protection (Hinds' Feet): it would be a third route through turn 5. A later lesson or a drill (lesson 7 left it out).
- Five Smooth Stones on a weapon (legal; left out to keep turn 5 to two routes).
- Harm from a neutral card an opponent controls: a later lesson (lesson 7 left it out). "Good cards don't harm your Heroes" on the table: a later lesson (lesson 8 left it out).

### 7. Fortresses, Artifacts and the Reserve (Intermediate)
Teaches: the preparation phase, one active Artifact, Fortresses that hold or help characters, and taking cards from the Reserve.
Built 2026-12-08 to its own design (`2026-12-08-learn-lesson-7-design.md`, approved by Tim and read by a rules reviewer and a common-sense reviewer). The first game to five Lost Souls: three battles, then Son of God and New Jerusalem. The learner runs their own phases one at a time, as each has something to wait for: Storehouse searches the Reserve in Upkeep, Artifacts go down and up in Preparation. Choices: the attacker each turn, the block against Moses (Prison Keepers, Herod Archelaus or none), and the Reserve pick on turns 3 and 5 (David's Staff or Five Smooth Stones). Five turns, ends 5 to 0-2 (the opponent's souls depend on the learner's blocks).
Cards, as built:
- Learner: Joab, Asahel, Hushai; Storehouse; Ark of the Covenant and Wool Fleece; Help for David (new: draw 1 if your opponent has hand advantage) and Dedicated to the Lord (new: activate an Artifact); Prison Keepers and Herod Archelaus, whose protection the learner's own Ark prevents; Son of God and New Jerusalem. Three enhancements with no use (Hands Held Up, Samson's Strength, Jacob's Ladder; not Honey from a Lion, which shares its picture with Samson's Strength). Reserve: David's Staff, Five Smooth Stones, Abishai, Shields of Gold.
- Opponent: Philistine Raiders, Philistine Governors, Lahmi; Philistine Outpost and Altar of Dagon; Moses and plain White Heroes; no enhancement all game. Reserve: Goliath, Ishbibenob, Servants of Achish.
Removal: **bounce** from the Reserve side (David's Staff: reserve this card to bounce a card), or discard with Five Smooth Stones, the learner's call. Five Smooth Stones is a weapon: a warrior (Joab, Asahel) keeps it after the battle, and Hushai does not (changed 2026-12-09 after Tim's first play, with the other fixes listed at the end of the lesson's design).
Not in this lesson: Tent of Meeting, Judge's Seat, Potter's Field, Wall of Protection, Pharaoh's Throne Room, David's Harp, Tables of the Law and Philistine Armor Bearer (one Fortress and one Artifact a side was enough to carry the rules); a Fortress that holds characters; harm from a neutral card an opponent controls; negating a protection.

### 8. Picking your fight (Intermediate)
Teaches: a character with two brigades, withdrawing from battle, choosing which character blocks, topdeck, banding to an opponent's Hero.
Built 2026-12-23 to its own design (`2026-12-23-learn-lesson-8-design.md`, approved by Tim). A game to five Lost Souls: three battles, then Son of God and New Jerusalem. Choices: which enhancement goes first on turn 1, blocking or not on turns 2 and 4, Ehud's blocker on turn 3 (with a trap the table takes back), and whose Hero Barak borrows on turn 5. Ends 5 to 0-2 (the opponent's souls depend on the learner's blocks).
Cards, as built:
- Learner: Boaz (new: gold and purple, 6 / 6, no ability), Jephthah, Ehud (choose an Evil Character to block), Barak (may band to opponent's Hero); Strength, Royal Parade, Hands Held Up (white, played on the borrowed Caleb); Pharaoh's Butler with Egyptian Spears (withdraw) and No Straw! (topdeck); Son of God and New Jerusalem.
- Opponent: Philistine Charioteers with No Blacksmiths in Israel; Philistine Governors, Egyptian Guards (withdraw all gold Heroes in battle), Goliath; Caleb, Aaron, Moses and plain White Heroes.
Removal: **withdraw** and **topdeck**.
Not in this lesson: first strike and paralyze (Shamgar's Oxgoad, Elhanan), a drill of their own, lesson 9; King Achish, for lesson 10; "Good cards don't harm your Heroes" on the table.

### 9. First strike and paralyze (Advanced drill)
Teaches: paralyzing a character to keep it out of battle, and first strike when both sides would fall.
Built 2026-12-23 to its own design (`2026-12-23-learn-lesson-9-design.md`, approved by Tim). The first lesson that begins mid-game, two souls each. Three turns, ends 4 to 2. Choices: whom Elhanan paralyzes (Pharaoh's Horsemen are a trap the table takes back), and which enhancement saves Gideon.
Cards, as built: Elhanan, Gideon, Shamgar's Oxgoad (first strike), Samson's Strength; Goliath, Pharaoh's Horsemen, Christian Martyr.
Not in this lesson: first strike on both sides or on an Evil Character, healing, a paralyze with a time limit.

### 10. Mass banding (Advanced drill)
Teaches: banding to several characters at once, and two ways to break up a band.
Built 2026-12-28 to its own design (`2026-12-28-learn-lesson-10-design.md`). Begins mid-game, two souls each. Two turns, ends 3 to 2. Choices: which Judges join Hannah, which blocker answers the opponent's band, and with King Achish who stays (Samson is a trap the table takes back).
Cards, as built: Hannah, Jephthah, Gideon, Eli, As One Man; King Achish, The Twelve-Fingered Giant; Goliath, Deborah, Jair, Samson.
Not in this lesson: Muster at Aphek (a mass band on the blocking side), Gideon's 300.

### 11. Star abilities (Advanced drill)
What a STAR ability is and when it can be used. REG 11.1 p.122-123: a star card drawn by game rule (the opening hand, or the draw 3 at the start of a turn) may be revealed to use its star ability, after Lost Souls are replaced and before Lost Soul abilities from that draw. Read the full entry before scripting.
Cards: Jair (gold Hero, STAR: Draw 1), The Spoilers (black EE, STAR: discard the top card of opponent's deck). Both carry `icons: ["Star"]`; the Forge renderer draws no star symbol, so the "STAR:" prefix is the visible cue.

### 12. Toss (Advanced drill)
What tossing an enhancement does to a battle (REG 11.1 p.85; "next Enhancement" toss effects are ongoing). Read the entry before scripting.
Cards: Turned Against Themselves (gold GE: toss the next evil Enhancement played this battle).

### 13. Sites (Advanced drill)
Lost Souls kept in a Site, and how a Hero gets access to rescue them (REG 11.1 glossary p.121-122, Site Access p.81, Preparation Phase p.117).
Cards: Gaza (gold Site), Ziklag (purple Site), Jonathan's Armorbearer (purple Hero with access to all Sites; archived in the Forge as of 2026-12-23, so check it first).

### 14. Building a deck (Advanced)
Putting together a first deck to play other people. Not a table game: it hands off to the deck builder (`/decklist/card-search`) and the Deck Building Rules (`DOCS.deckBuildingRules` in `lib/resources.ts`). Beginnings cards are not in the card catalog, so this lesson has to use real cards or starter decks. Shape still open.

## Concepts to be sure to cover

Asked for by Tim on 2026-12-04. Check this list when scoping a lesson.

| Concept | Where it stands |
|---|---|
| Hand advantage | Lesson 7, turn 1. Card: Help for David. |
| Banish | Not placed in a lesson yet. Removal that isn't discard, so it goes inside another lesson. The set has no card that banishes (checked 2026-12-04). |
| Toss | Lesson 12. Card: Turned Against Themselves. |

## Cards the set still lacks after batch five

From the survey on 2026-11-28, not yet asked for: Curses and Covenants, heal, a card that looks at or discards from the opponent's hand. None is needed by lessons 3 to 14 as planned. Territory-class Enhancements were already there (Dedication of Samuel, Make Bricks, Bringing Fear).

To check with Tim:
- ~~Sling, David's Staff and Five Smooth Stones carry the Warrior class where a Weapon might be meant.~~ Answered by Tim, 2026-12-09: Five Smooth Stones is a weapon and stays on a warrior. On an enhancement, class "Warrior" in the Forge row means weapon. Lesson 7 does this since PR #832. Lesson 6 still discards Five Smooth Stones and Sling after its last battle (the lesson ends there); not changed.
- Batch five's scripture was written as KJV from memory; check the verses.
- Lost Soul "Hungry" has no artist credit (the original card says Artist Unknown).

## What the table needs before the later levels

- **Intermediate (6 to 8):** a step that accepts any of several moves and branches on the choice. Built for lesson 6: `branch` steps whose routes rejoin the script, `rewind` steps for a trap, `allOf` / `not` / `battleWinning` expectations, and `learnerRunsPhases` (see `app/learn/lessons/types.ts`).
- **Advanced drills (9 to 13):** starting a lesson from a board already set up mid-game. Built for lesson 9: `Lesson.start` names the dealt cards that begin in a territory or a Land of Redemption, and the phase. Still to add when a drill needs it: cards starting in a discard pile, a Site or with a note.
