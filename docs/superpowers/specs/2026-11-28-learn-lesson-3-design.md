# Learn to Play, lesson 3: Interrupt and prevent

Agreed with Tim (site owner) on 2026-11-28. Builds on lessons 1 and 2 (`app/learn/lessons/firstBattle/`, `bandAndNegate/`) and the course plan (`2026-11-28-learn-roadmap.md`). Read lesson 2's handoff (`2026-11-27-learn-lesson-2-handoff.md`) for the rules every lesson follows: BaboonyTim's voice, the line rules the tests enforce, how the script and the runner work.

## Why

Interrupt and prevent are the next two words a new player meets on real cards, and they are easy to confuse with negate (lesson 2). The lesson sets the three side by side by timing:

- A **prevent** is played *before* the card it stops. That card's ability never starts; its numbers still count.
- An **interrupt** is a *pause*. In the pause other things happen; then the paused ability comes back, unless its card left play, it was negated or prevented, or no character is left to use it (REG 11.1 p.55).
- A **negate** made before an ability starts works as a prevent for the rest of the phase (REG p.57). Tim asked for this link to be taught.
- **Cannot be prevented** guards against prevents and negates made *before* the card is played; **cannot be interrupted**, against interrupts and negates made *after*; **cannot be negated**, against all of them, and every Dominant has it (REG p.16-18).

Tim's words: "Let's make sure we sprinkle in cbp, cbn, cbi where appropriate. And point out that if we try to negate something that is cbi, it won't work, and the relationship between negating something ahead of time and prevention."

## Shape

Same format as lessons 1 and 2: a whole game, heavily scripted (every learner step allows exactly one move), first to four Lost Souls, the fourth taken with Son of God. Learner: gold Judges and pale green Egyptians; opponent: purple and black. Learner goes first and skips the draw. Seven turns, about 14 minutes. Ends 4-1.

It also **introduces the card menu** (Tim: "can we introduce the right click menu here? To send a card to the bottom of a given deck requires it."). The learner opens it twice: Bottom of Deck on turn 2, and the "Negated" note on turn 7.

## The game

Numbers are strength / toughness; totals are per side (`app/play/lib/battleMath.ts`).

1. **You: prevent, done by you.** Samson (10/10) attacks from hand; Goliath (12/12) blocks. You have the initiative. Prayer at Mizpeh ("Prevent the next Evil Enhancement.") makes Samson 12/13; Goliath is now losing. They play Sword ("Discard a card.", 3/4) aimed at Samson: stamped *Prevented*, its numbers still count (15/16 vs 12/13). Strength (4/4) makes Samson 16/17 and wins. **1-0**
2. **Them: prevent, done to you; cannot be prevented; the card menu.** Benaiah (8/8) attacks; Tall Egyptian (9/9) blocks from hand. They play Jashobeam's Spear ("Prevent the next evil card played in battle.", 4/3): 12/11 vs 9/9. Make Bricks ("Underdeck a hero. Cannot be prevented.") works anyway. It would leave them nobody in battle, so they have Special Initiative first (one chance to play an enhancement that interrupts or negates; a Dominant cannot be played then), and they have none. Then you open Benaiah's card menu and choose Bottom of Deck. They have no Evil Character in battle, so their Philistine Chariots (an *evil* enhancement) cannot answer; the battle ends.
3. **You: interrupt, done to you; it comes back.** Gideon (6/6) attacks from hand; The Twelve-Fingered Giant (6/12) blocks. Ehud's Dagger (2/0, "Discard an evil character.") still leaves Gideon losing by the numbers, so the ability must win it. That would leave them with no character: Special Initiative, theirs. Philistine Chariots ("Interrupt the battle. Draw 2 cards. You may play an Evil Enhancement."): the Dagger is stamped *Interrupted*, they draw two, find nothing. The pause ends, the stamp comes off, and you discard the Giant. Gideon is a warrior and keeps the Dagger. **2-0**
4. **Them: interrupt, done by you; cannot be interrupted.** Asahel (4/4) attacks; Cruel Taskmaster (6/6, "Discard the top 2 cards of opponent's deck. Cannot be interrupted.") blocks from hand, and you carry out his ability from his card menu ("Discard top 2 cards of opponent's deck") (BaboonyTim: nothing can pause or negate it once it is in play). They play Five Smooth Stones ("Discard an evil card in battle...") aimed at Taskmaster. Special Initiative, yours: Egyptian Chariots pauses the Stones (*Interrupted*), you draw two (Sword, Egyptian Wise Men), and aim Sword at Asahel. That would leave them nobody in battle: their Special Initiative, with no good enhancement to answer. You discard Asahel in the pause, so the Stones have no character in battle to use them and never come back (Interrupt, p. 56, condition 3). The battle is over; both of Taskmaster's weapons are discarded after it.
5. **You: bounce.** Deborah (4/4) attacks from hand and bands Samson from your territory (14/14). Servants of Achish (2/3) block so they can play a card: Displeased Philistines ("Interrupt the battle. Bounce 2 heroes."). In the pause, Deborah and Samson go back to your hand. Special Initiative, yours, but you hold no interrupt or negate. Bounced is not discarded.
6. **Them: a prevent you cannot get round, and cannot be interrupted.** In their Preparation Phase they put David and Philistine Raiders in their territory and equip David with Shields of Gold (2/2). Jonathan ("May band to David. Prevent Evil Characters. Cannot be interrupted.", 6/6) attacks from hand and bands David: 18/11. Your best blocker is Tall Egyptian, 9/9. Egyptian Wise Men ("Negate Heroes.") would be the answer, but its ability would be prevented as it entered battle, and a negate after Jonathan's card cannot touch a cannot be interrupted ability anyway. Blocking only loses a card, so you let them through and give up a soul. **2-1**
7. **You: negating ahead of time is a prevent; cannot be negated.** In your Preparation Phase Samson goes to your territory and you give him Jawbone of a Donkey (new card, 3/2 gold weapon, "Negate an evil card."); equipping does not use it. Samson attacks; as he enters battle the Jawbone's ability negates Philistine Raiders in their territory, and you mark it with the card menu's "Negated". Raiders blocks, but its ability ("You may discard a good card in a territory.") never starts: the negate came first, so it works as a prevent. (Had Raiders said cannot be prevented, the Jawbone could not have stopped it; cannot be interrupted would not help, because the negate came before Raiders was played into battle: Modifier Listing p. 17-19, Play p. 116.) Samson 13/12 beats 7/6. **3-1.** Son of God (every Dominant cannot be negated) rescues the fourth. **4-1**

### The decks (top first)

Learner: Lost Soul "Prisoner", Lost Soul "Shut Door"; hand Samson, Prayer at Mizpeh, Strength, Tall Egyptian, Make Bricks, Gideon, Deborah, Pharaoh's Butler; turn 3 Ehud's Dagger, Cruel Taskmaster, Egyptian Chariots; turn 4 (Chariots) Sword, Egyptian Wise Men; turn 5 Eli, Hannah, Honey from a Lion; turn 7 Jawbone of a Donkey, Son of God, Jephthah; then fillers never drawn.

Opponent: Lost Soul "Widow", Lost Soul "Lost Boy"; hand Goliath, Sword, Benaiah, Jashobeam's Spear, The Twelve-Fingered Giant, David, Asahel, Servants of Achish; turn 2 Lost Soul "Captive", Philistine Chariots, Joab, Hushai; turn 3 (Chariots) Eleazar, Sibbechai; turn 4 Lost Soul "Shepherds", Five Smooth Stones, Displeased Philistines, Elhanan; turn 4 (Taskmaster) Come and Fight, No Blacksmiths in Israel; turn 6 Jonathan, Shields of Gold, Philistine Raiders; then fillers.

What each hand must and must not hold, so every line is true (the whole-script test checks these):
- Turn 1: no Ehud's Dagger for the learner (it would discard Goliath outright); the opponent holds Sword as its only black enhancement (Philistine Chariots comes on turn 2).
- Turn 2: Make Bricks is the learner's only evil enhancement; Tall Egyptian its only blocker that beats 8/8.
- Turn 3: Ehud's Dagger is the learner's only good enhancement; the two cards the Chariots draw are not Displeased Philistines (playing it in the pause would bounce Gideon and stop the Dagger for good).
- Turn 4: the two cards Taskmaster discards are not needed later and are not Lost Souls.
- Turn 6: no learner card or combination makes 11 strength or survives 18; the learner holds no evil enhancement.
- Turn 7: Raiders and Servants of Achish are the evil cards in their territory; the opponent holds no black enhancement.
- Hands are eight or fewer at each turn's end.

## Decisions (Tim's, as he made them)

- Jonathan was edited by Tim in the Forge to "May band to David. Prevent Evil Characters. Cannot be interrupted." The Michal idea is scrapped.
- Jawbone of a Donkey is a new Beginnings card with Tim's Tissot art (`tmp/tissot_samson_slays_a_thousand_men.webp`); seeded as a draft on 2026-11-28 (3/2, "Negate an evil card.", Judges 15:15).
- Turn 6 is a band the learner cannot profitably block; turn 7 is his weapon-negates-ahead-of-time design.

## My calls (Tim can reverse)

- Shields of Gold on David on turn 6: Jonathan and David alone are 16/9, and Tall Egyptian (9/9) would take both down with him.
- Cruel Taskmaster blocks on turn 4, not Tall Egyptian: both Chariots are Weapons, so Tall Egyptian (a warrior) would keep Egyptian Chariots and turn 6 would become a good block. Taskmaster is not a warrior, so the weapons go at the end of that battle, and it puts a cannot be interrupted card in front of the learner before Jonathan.
- Trumpets and Torches and Counsel of Abigail sit out.
- Make Bricks introduces underdeck a lesson before the roadmap's lesson 4.
- A weapon that is about to be stamped or lost lies loose beside its character, as an enhancement does, so the stamp shows. A weapon that is kept is attached (Dagger on Gideon after its battle; Shields on David and the Jawbone on Samson in the Preparation Phase). Lesson 2 attaches on play; a stamp on a card tucked behind its warrior would not show.
- "Prevented" and "Interrupted" are drawn as stamps on every table, as "Negated" is, but only when that note is written on a card. The card menu still offers only "Negated".

## What the table needs

1. **Stamps** for the notes "Prevented" and "Interrupted", the same plate as "Negated" (`app/shared/utils/negatedStamp.ts`, `GameCardNode`).
2. **The card menu in a lesson**, for one named card, with only the step's items working (`bottom-of-deck`, `negated`, and `ability` for Cruel Taskmaster's registry entry, `discard_opponent_deck` top 2; its request to the far seat is approved at once in a solo game). Today the lesson gate closes every menu (`MultiplayerCanvas` "Lesson gate: menus..."), and a long-press reads the card. The gate needs a `menus` list and a `setNote` judgement; `moveCardToBottomOfDeck` is already judged as a move to the deck.
3. **A gesture hint** on a line that asks for the menu: "Right-click the card" on a mouse, "Press and hold the card" on touch. Lines themselves never name a gesture (a test enforces it).
4. **Cards out of a deck**: the opponent's two draws (Philistine Chariots, by the script) and Taskmaster's two discards from their deck (by the learner, from his menu). The script's idea of each deck (`scriptAt`) must follow, or the runner "repairs" the deck.
5. **Expectations** for a note on a card and for a card at the bottom of a deck (or in a deck at all, which `cardInZone` already covers).

No game-server change is expected: bottom-of-deck, notes and attaching already exist.

## Not in this lesson

Free choices, branching, wrong-pick replays (Intermediate lessons). "Cannot be negated" as a played card of its own (Dedication of Samuel): Son of God carries it, and lesson 4 is Dominants.

## Checking it

Lesson tests (line rules, cards named in lines are previewed, every card named in `cardNames.ts`), a whole-script test with the in-memory table, `tsc`, and a play-through in a browser at 1440x900 with a mouse and 844x390 with touch, including the card menu on both, every stamp, and a reload mid-lesson. A goldfish game after the canvas change.
