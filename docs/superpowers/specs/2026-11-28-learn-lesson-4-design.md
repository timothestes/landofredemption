# Learn to Play, lesson 4: Dominants

Plan for the fourth lesson, written 2026-11-28 from the course roadmap (`2026-11-28-learn-roadmap.md`, agreed with Tim, the site owner). Builds on lessons 1 to 3 (`app/learn/lessons/firstBattle/`, `bandAndNegate/`, `interruptAndPrevent/`). Lesson 3 is PR #768, not merged yet; this lesson is built on its branch and its PR is stacked on #768. Read lesson 2's handoff (`2026-11-27-learn-lesson-2-handoff.md`) and lesson 3's design (`2026-11-28-learn-lesson-3-design.md`) for the rules every lesson follows.

Tim asked for an adversarial reviewer to sign off on this plan in his place. Revision 2 took in the first review (turn 3's Angel of the Lord moved into the battle, Son of God discarded before New Jerusalem, the copy rule's citation, Special Initiative named each time, line fixes).

**Revision 3** takes in Tim's review of the built lesson (2026-11-28, his words in quotes):

- New cast: "have them fight a different evil brigade and evil cards", "attack with new heroes instead of samson ... Bonus points if you use blue brigade for the new heroes and enhancements. Remember, blue brigade is genesis themed." The learner's heroes are now blue Genesis heroes (Jacob, Abraham, Isaac) with a blue enhancement; the opponent's evil side is brown Genesis foes (Esau, Laban, Esau's Anger). These are new Beginnings cards (below).
- "for the battle where the opponent is using pillar of fire to try and win the battle, make sure we have Burial that we can play before we die to prevent the opponent from rescuing even though we die." Burial comes into this lesson (it was set aside for lesson 5). The game now ends **4-0**.
- "introduce the concept of dom initiative here. If playing a dominant on opponent's turn, we need to give them an opportunity to play a dominant first basically." The REG calls this Action Priority (below); it is taught on turn 2 and comes round on turns 3 and 4.
- "for special initiative, can we iterate only enhancements can be used there? Not dominants." Said on turn 2 and again on turn 3, where the learner holds Dominants and cannot use them.
- Lines he dictated or changed: Son of God held "for the winning soul or if they need to get down to the 8 card hand size limit"; "But you have an evil dominant that could stop him cold. Dominants can be played on your opponent's turn too."; "Just not before the first turn, or while another card is still doing what it says. Dominants cannot be played in special initiative"; "so say so" and "it will keep" go; the line "Played in your battle, Son of God would be that battle's rescue. After it, it rescues a soul of its own." is cut ("makes no sense").

## What it teaches

The roadmap: "Dominants can be played by either player at almost any time (check REG 11.1 for the exceptions before scripting), and when to hold Son of God." Lesson 3's last line already promises it: "Next lesson is all about Dominants, the cards nobody can stop."

The rules it rests on (REG 11.1, page numbers as printed):

- **What a Dominant is.** "A lamb or grim reaper illustration located in the icon box identifies a Dominant ... All abilities on Dominants cannot be negated. A Dominant can be played at any time on the active player's turn regardless of initiative provided no effects are resolving. Dominants are discarded after they are played, unless their ability states otherwise." (Glossary, Dominant, p. 103.) Lamb = good Dominant, grim reaper = evil Dominant (Card Type, p. 98). "All Artifact, Dominant and Fortress cards are considered unique. A player may control only one of these at any time." (Duplicate Card, p. 104.)
- **Either player, any turn, the active player first.** "The priority to play a Dominant is laid out under Action Priority" (Dominant, p. 103). Action Priority level 2: "each player can play a Dominant"; "the active player initially has Action Priority during each phase of their turn. Then Action Priority is given to inactive players in turn order"; in the Battle Phase "the active player initially has Action Priority, regardless of initiative" (Glossary, Action Priority, p. 90). So before the learner plays a Dominant on the opponent's turn, the opponent has the first chance to play one; and on the learner's own turn the learner has it first. A Dominant has no brigade, so either player may play a good or an evil one.
- **The exceptions ("almost").** "Dominants cannot be played ... during the Pre-Game Phase" (Pre-Game Phase, p. 117), and not while an effect is resolving (p. 103 above). Special Initiative suspends the removing effect and lets the player "play an Enhancement that will interrupt or negate" it (p. 122): a Dominant cannot be played there.
- **Nothing can stop one once played.** "The cannot be negated modifier ... makes it so that the modified ability cannot be affected by any interrupt, prevent or negate effect" (Cannot be Negated, p. 18). So Special Initiative gives no answer to a Dominant (p. 122).
- **One battle a turn.** "Only one battle per turn is allowed, unless an ability allows for additional battles." (Battle Phase, p. 94.) A Dominant needs no battle.
- **Underdeck.** "An underdeck effect moves cards to the bottom of their owner's deck" (Topdeck and Underdeck, p. 84). Pillar of Fire takes an enhancement out of a battle, numbers and all; Burial ("Underdeck any number of Lost Souls.") takes the learner's own souls out of the Land of Bondage before a battle the learner is losing ends, so the winning Hero has no soul to rescue: "A rescue attempt is successful if the Hero(es) win the battle and have access to a Lost Soul" (Rescue Attempt, p. 119). On the table, Battle Lost with no soul at stake ends the battle without the soul chooser (`resolve_battle` in `spacetimedb/src/index.ts`).
- **Copy.** New Jerusalem: "Copy the last good Dominant played during this phase." Targeting the last card played reaches it "regardless of the current location of those cards, but can only target cards played in the current phase" (Targeting, p. 12); so it copies Son of God from the discard pile (Copy, p. 37). Son of God is discarded first (Duplicate Card, p. 104).

## Shape

Same format as lessons 1 to 3: a whole game, heavily scripted (every learner step allows exactly one move), first to four Lost Souls, finished with Son of God (here its copy). Learner: blue Genesis heroes and pale green Egyptians (Joseph's Egypt); opponent: purple mighty men and brown Genesis foes. Learner goes first and skips the draw. **Five turns**, about 13 minutes. Ends **4-0**.

| Idea | You do it | Done to you |
|---|---|---|
| A Dominant in battle, in place of an enhancement | Pillar of Fire, turn 1; Angel of the Lord, turn 3; Burial, turn 4 | Christian Martyr, turn 3; Pillar of Fire, turn 4 |
| A Dominant on the other player's turn, after Action Priority | Christian Martyr, turn 2; Burial, turn 4 (they pass first) | Christian Martyr, turn 3 (you pass first) |
| A Dominant outside battle | Son of God and New Jerusalem, turn 5's Discard Phase | none |
| Holding a Dominant until it is needed | Son of God, turns 1 to 5; Burial, turns 1 to 4 | Their Christian Martyr, turn 2 to turn 3 |
| Special Initiative: only an enhancement, so no answer to a Dominant | They have it: turns 2 and 3 | You have it, holding Dominants you cannot use: turn 3 |
| Underdeck | Esau's Anger (turn 1), your own Lost Souls (turn 4) | Ruthless, turn 4 |

## The game

Numbers are strength / toughness, summed per side (`app/play/lib/battleMath.ts`).

1. **You: your first Dominant, in battle.** Jacob (10/10) attacks from hand; Esau (12/12), Jacob's brother, blocks from hand. You are losing: Jacob's Ladder (4/4, blue, matches Jacob's brigade) makes Jacob 14/14. They play Esau's Anger (3/3): Esau 15/15. BaboonyTim explains a Dominant and reads Pillar of Fire: "Underdeck an evil card (except a character)." A negate would do nothing (Esau's Anger has no ability, and its numbers would still count). You put Pillar of Fire in your territory, open Esau's Anger's card menu, choose Bottom of Deck, and discard Pillar of Fire. Esau is 12/12: 14 beats 12. Win Battle. **1-0.** BaboonyTim points out Son of God ("Rescue a Lost Soul."): you could play it now, but many keep it for the winning soul, or for when they must get down to the 8 card hand size limit. Hold it.
2. **Them: Action Priority, then a Dominant on their turn.** They put Laban (6/12) in their territory. Abishai (8/8) attacks from hand. Your only Evil Character in hand is Pharaoh's Butler (1/2). Tim's line: "But you have an evil Dominant that could stop him cold. Dominants can be played on your opponent's turn too." Christian Martyr: "Discard a Hero." It is their turn, so they get the first chance to play a Dominant (Action Priority); they pass (they hold Christian Martyr of their own, kept for later). You play yours, aimed at Abishai: they have Special Initiative, which allows only an enhancement, never a Dominant, and no enhancement can interrupt or negate a Dominant. You discard Abishai and then Christian Martyr. "A Dominant can go in on any turn, in battle or out, with or without the initiative." / Tim's: "Just not before the first turn, or while another card is still doing what it says. Dominants cannot be played in Special Initiative." Their rescue attempt is over.
3. **You: a Dominant in battle, answered by theirs.** You draw Angel of the Lord, Tall Egyptian, Ruthless. Jacob attacks from your territory; Laban blocks from theirs. Stalemate (10 cannot beat 12, 6 cannot beat 10); they played last, so the initiative is yours, though a Dominant needs none. Angel of the Lord ("Discard an Evil Character."): their Special Initiative, no answer; you discard Laban; the script discards the Angel. It is your turn, so you have the first chance to play another Dominant; you keep yours. Then they play Christian Martyr on your turn, aimed at Jacob: your Special Initiative allows only an enhancement, so not your Dominants, and no enhancement could interrupt or negate theirs. Jacob goes; your battle is over (one a turn); End Battle. **1-0.**
4. **Them: underdeck done to you, and Burial.** Benaiah (8/8) attacks from hand; Tall Egyptian (9/9) blocks. Royal Parade (3/3): 11/11. Ruthless (3/3): 12/12. Their Pillar of Fire puts Ruthless under your deck: 9/9 against 11/11, and you cannot win. But Burial ("Underdeck any number of Lost Souls.") can leave Benaiah nobody to rescue. It is their turn, so they have the first chance to play a Dominant; they have none left and pass. You play Burial and put each of your two Lost Souls on the bottom of your deck from its card menu; the script discards Burial. Tall Egyptian is defeated (you discard him); Battle Lost; your Land of Bondage is empty, so Benaiah rescues nobody. **1-0.**
5. **You: holding pays.** You draw New Jerusalem, Isaac, Hannah. New Jerusalem: "Copy the last good Dominant played during this phase." You need three souls: a battle for one, then Son of God and New Jerusalem for two. Abraham (8/8) attacks from hand; they do not block; Win Battle. **2-0.** Discard Phase: Son of God (**3-0**), discarded by the script; New Jerusalem copies it from your discard pile (**4-0**). Outro, hook for lesson 5 (Lost Souls), "Good game!"

### New Beginnings cards

Made in the Forge's Beginnings set as drafts (Tim edits them there from then on), art cut from catalog scans under Tim's art rules (no JJ Tissot unless nothing else, no AI-made art, no watermarked 2024/2026 scans, nothing harsh for a beginner), then pulled. No ability text: the lesson teaches Dominants, not these cards.

| Card | Type, brigade | Numbers | Reference |
|---|---|---|---|
| Jacob | Hero, Blue | 10/10 | Genesis 32:28 |
| Abraham | Hero, Blue | 8/8 | Genesis 15:6 |
| Isaac | Hero, Blue | 6/6 | Genesis 26:24 |
| Jacob's Ladder | GE, Blue | 4/4 | Genesis 28:12 |
| Esau | Evil Character, Brown | 12/12 | Genesis 27:41 |
| Laban | Evil Character, Brown | 6/12 | Genesis 31:23 |
| Esau's Anger | EE, Brown | 3/3 | Genesis 27:42 |

Burial (evil Dominant, "Underdeck any number of Lost Souls.", Matthew 27:7) was already in the Forge set; this revision pulls it into the lesson data.

### The decks (top first)

Learner (`LEARNER_DECK`):
- Deal: Lost Soul "Prisoner", Lost Soul "Shut Door"; hand Jacob, Jacob's Ladder, Pillar of Fire, Son of God, Christian Martyr, Pharaoh's Butler, Burial, Abraham.
- Turn 3: Angel of the Lord, Tall Egyptian, Ruthless.
- Turn 5: New Jerusalem, Isaac, Hannah, Mother of Samuel.
- Never drawn: Egyptian Soothsayers, Samson's Strength, Egyptian Harvesters; under them by the end, Ruthless, then Prisoner and Shut Door.

Opponent (`OPPONENT_DECK`):
- Deal: Lost Soul "Widow", Lost Soul "Lost Boy"; hand Esau, Esau's Anger, Abishai, Laban, Benaiah, Asahel, Joab, Hushai.
- Turn 2: Lost Soul "Captive", Christian Martyr, Philistine Governors, Servants of Achish.
- Turn 4: Lost Soul "Shepherds", Royal Parade, Pillar of Fire, Eleazar.
- Never drawn: David, Elhanan, Lahmi, No Blacksmiths in Israel, Ishbibenob.

What each hand must and must not hold (the whole-script test checks these):
- Turn 1: Jacob's Ladder is the learner's only good enhancement; no Angel of the Lord. Esau's Anger is the opponent's only enhancement; it holds no Dominant.
- Turn 2: Pharaoh's Butler is the learner's only Evil Character in hand. The opponent holds no interrupt or negate, and holds Christian Martyr when it passes Action Priority.
- Turn 3: Laban is the only character in the opponent's territory; it holds Christian Martyr, no enhancement, no other Dominant. The learner holds no good enhancement and no enhancement that interrupts or negates, and holds Son of God and Burial.
- Turn 4: Ruthless is the learner's only evil enhancement; Royal Parade the opponent's only good one; after Pillar of Fire the opponent holds no Dominant; the learner's Land of Bondage holds exactly Prisoner and Shut Door.
- Turn 5: the opponent holds no enhancement, no Dominant, and no blocker that beats Abraham; its Land of Bondage holds three souls.
- Hands are eight or fewer at each turn's end (learner 5, 4, 6, 3, 3).

## Decisions and my calls (Tim can reverse)

- **Brown for the new evil brigade.** Not red, not evil gold (his rule); brown carries the Genesis foes in the Patriarchs set (Esau, Gifts for Esau, Brothers' Envy). Esau and Laban are Jacob's own rivals, so the learner's blue heroes fight their story's villains.
- **The opponent's heroes stay purple**, and the black cards it holds but never plays (Philistine Governors, Servants of Achish, fillers) stay: the learner never sees them.
- **"Action Priority", the REG's name**, for what Tim called "dom initiative"; no coined term.
- **The learner passes Action Priority on turn 3 by a line, not a control**: the table has no pass button (the turn bar's priority request is not shown), so BaboonyTim says it and the opponent's card follows.
- **The fourth soul is taken by New Jerusalem copying Son of God**, as revision 2.
- **The learner discards its own Dominant on turns 1 and 2;** from turn 3 the script does it, to keep the pace.
- **Harvest Time stays out** (tokens; lesson 5).

## Lines that carry the rules

Tim's dictated lines go in word for word (capitals as the lessons write terms) and are listed in the test's `OWNERS_LINES`, allowed up to 140 characters; every other line keeps the one-or-two-sentence, 125-character rule.

- "They block with Esau, Jacob's brother, from their hand! He is 12 / 12."
- "You could play it now. But it cannot be negated and works at any time, so many keep it for the winning soul" / "or if they need to get down to the 8 card hand size limit." (Tim's words end the sentence after "for the winning soul"; it runs over two bubbles so each stays within the cap)
- "But you have an evil Dominant that could stop him cold. Dominants can be played on your opponent's turn too." (Tim's)
- "It is their turn, so they get the first chance to play a Dominant. This is called Action Priority."
- "They pass. Now you may play yours."
- "Special Initiative lets them play only an enhancement, not a Dominant. And no enhancement can interrupt or negate one."
- "Just not before the first turn, or while another card is still doing what it says. Dominants cannot be played in Special Initiative." (Tim's)
- "It is your turn, so you get the first chance to play another Dominant. You keep yours for later."
- "Special Initiative allows only an enhancement, so not your Dominants. And no enhancement can interrupt or negate theirs."
- Turn 4: "It is their turn, so they get the first chance to play a Dominant, even though the initiative is yours." (where Action Priority and initiative part)
- "You cannot win this battle now. But you can keep them from rescuing a soul."
- "Burial is an evil Dominant [reaper]. Under its picture it says: Underdeck any number of Lost Souls."
- "Your Land of Bondage is empty, so Benaiah won the battle but rescues nobody."
- "You still hold Son of God. Choose End Turn."
- "The battle comes first. Abraham is 8 / 8, and he makes the rescue attempt."
- End screen `learned`: "Dominants", "Any turn", "Burial", "Holding Son of God", "New Jerusalem" (79 characters with "You learned: "; cap 80).

## What the software needs

1. Built in revision 2: the `underdeck` script action, the script's deck following an underdeck (script or Bottom of Deck), the lamb and grim reaper line icons.
2. **Cards:** the seven new cards and Burial in `cardNames.ts` and `cards.ts`, pulled with `make pull-beginnings`. Goliath, Come and Fight, The Twelve-Fingered Giant, Samson, Strength, Gideon, Eli, Jephthah leave this lesson's decks (other lessons keep them).
3. **Bottom of Deck on a Lost Soul in the Land of Bondage**, from its card menu (`allow.menu`, item `bottom-of-deck`, `from: land-of-bondage`): check in a browser that the item is offered there.
4. **The lesson script and its tests** (`dominants/lesson.ts`, `__tests__/lesson.test.ts`, `__tests__/wholeScript.test.ts`): `defeated` = Esau, Tall Egyptian; `byAbility` = Abishai, Laban, Jacob; the opponent ends with no soul; the learner's deck ends Soothsayers, Samson's Strength, Harvesters, Ruthless, Prisoner, Shut Door.
5. **Docs:** this file; the roadmap (Burial in lesson 4).

No game-server change.

## Not in this lesson

Harvest Time (lesson 5). Deck-building limits on Dominants (lesson 13). Free choices and branching (intermediate lessons).

## Checking it

`vitest` over `app/learn`, `app/play/lesson`, `app/shared`, `lib/cards`; `tsc`; the whole-script test plays the lesson on the in-memory table. A browser walk at 1440x900 with a mouse and a spot check at 844x390 with touch: Esau's Anger's card menu (lying on Esau), Christian Martyr on the opponent's turn, Burial and the two Lost Souls' card menus in the Land of Bondage, Battle Lost with an empty Land of Bondage, the two rescues without a battle. A reload mid-lesson.
