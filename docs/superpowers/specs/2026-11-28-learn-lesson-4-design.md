# Learn to Play, lesson 4: Dominants

Plan for the fourth lesson, written 2026-11-28 from the course roadmap (`2026-11-28-learn-roadmap.md`, agreed with Tim, the site owner). Builds on lessons 1 to 3 (`app/learn/lessons/firstBattle/`, `bandAndNegate/`, `interruptAndPrevent/`). Lesson 3 is PR #768, not merged yet; this lesson is built on its branch and its PR is stacked on #768. Read lesson 2's handoff (`2026-11-27-learn-lesson-2-handoff.md`) and lesson 3's design (`2026-11-28-learn-lesson-3-design.md`) for the rules every lesson follows.

Tim asked for an adversarial reviewer to sign off on this plan in his place. Revision 2 takes in the first review (turn 3's Angel of the Lord moved into the battle, Son of God discarded before New Jerusalem, the copy rule's citation, Special Initiative named each time, line fixes).

## What it teaches

The roadmap: "Dominants can be played by either player at almost any time (check REG 11.1 for the exceptions before scripting), and when to hold Son of God." Lesson 3's last line already promises it: "Next lesson is all about Dominants, the cards nobody can stop."

The rules it rests on (REG 11.1, page numbers as printed):

- **What a Dominant is.** "A lamb or grim reaper illustration located in the icon box identifies a Dominant ... All abilities on Dominants cannot be negated. A Dominant can be played at any time on the active player's turn regardless of initiative provided no effects are resolving. Dominants are discarded after they are played, unless their ability states otherwise." (Glossary, Dominant, p. 103.) Lamb = good Dominant, grim reaper = evil Dominant (Icons, p. 98). "All Artifact, Dominant and Fortress cards are considered unique. A player may control only one of these at any time." (Unique, p. 104.)
- **Either player, any turn.** Action Priority level 2: "each player can play a Dominant" (Glossary, Action Priority, p. 90). The active player has priority first, then the other player. A Dominant has no brigade, so either player may play a good or an evil one.
- **The exceptions ("almost").** "Dominants cannot be played ... during the Pre-Game Phase" (Pre-Game Phase, p. 117), and not while an effect is resolving (p. 103 above).
- **Nothing can stop one once played.** "The cannot be negated modifier ... makes it so that the modified ability cannot be affected by any interrupt, prevent or negate effect" (Cannot be Negated, p. 18). So Special Initiative (lesson 3), which only allows an enhancement that interrupts or negates, gives no answer to a Dominant (Special Initiative, p. 122).
- **One battle a turn.** "Only one battle per turn is allowed, unless an ability allows for additional battles." (Battle Phase, p. 94.) A Dominant needs no battle.
- **Why Son of God waits until after your battle.** "If a rescue attempt becomes successful in the middle of the battle, it continues as a battle challenge and no more Lost Souls can be rescued by cards played in battle" (Rescue Attempt, p. 120). Son of God played in your own battle is that battle's rescue; played after it, it is a soul of its own.
- **Underdeck.** "An underdeck effect moves cards to the bottom of their owner's deck" (Topdeck and Underdeck, p. 84). Lesson 3 introduced it (Make Bricks); here it takes an enhancement out of a battle, numbers and all, where a negate leaves the numbers.
- **Copy.** New Jerusalem: "Copy the last good Dominant played during this phase." "Targeting the next or last card played targets those cards based on when they were played ... regardless of the current location of those cards, but can only target cards played in the current phase." (Targeting, p. 12.) So it copies Son of God from the discard pile, in the same phase. "The copied special ability activates as the last part of completing the copy effect." (Copy, p. 37.) The real card has the same wording (I/J+ and the 2019 promos).
- **Rescued souls are safe.** The Land of Redemption is out of play, and a rescued soul is "no longer a Lost Soul" (Locations, p. 111; Lost Soul, p. 112). Not taught here, but no line may suggest otherwise.

## Shape

Same format as lessons 1 to 3: a whole game, heavily scripted (every learner step allows exactly one move), first to four Lost Souls, finished with Son of God. Learner: gold Judges and pale green Egyptians; opponent: purple and black. Learner goes first and skips the draw. **Five turns**, about 12 minutes (lesson 3 is seven). Ends **4-1**.

Every new idea comes round more than once:

| Idea | You do it | Done to you |
|---|---|---|
| A Dominant in battle, in place of an enhancement | Pillar of Fire, turn 1; Angel of the Lord, turn 3 | Christian Martyr, turn 3; Pillar of Fire, turn 4 |
| A Dominant on the other player's turn | Christian Martyr, turn 2 | Christian Martyr, turn 3 |
| A Dominant outside battle | Son of God and New Jerusalem, turn 5's Discard Phase | none (lessons 1 to 3 played Son of God the same way) |
| Holding a Dominant until it is needed | Son of God, held turns 1 to 5; Angel of the Lord, held until the Giant blocks | Their Christian Martyr, held from turn 2 until their blocker is gone on turn 3 |
| Special Initiative cannot answer a Dominant | They have it and no answer: turn 2, and turn 3 after Angel of the Lord | You have it and no answer: turn 3 after Christian Martyr |
| Underdeck: the card goes, numbers and all | Come and Fight, turn 1 | Ruthless, turn 4 |

## The game

Numbers are strength / toughness, summed per side (`app/play/lib/battleMath.ts`). Every number below was checked against the Forge set on 2026-11-28.

1. **You: your first Dominant, in battle (a callback to lesson 1).** Samson (10/10) attacks from hand; Goliath (12/12) blocks from hand. You are losing, so the initiative is yours: Strength (4/4) makes Samson 14/14. They play Come and Fight (3/3): Goliath 15/15. BaboonyTim: this is the battle from your first game, which Honey from a Lion won (the line previews Goliath: Honey is not in this game); today you hold no other enhancement, but you hold Dominants. He explains a Dominant (lamb icon, played from the hand and not on a character, does what it says, then discarded, cannot be negated) and reads Pillar of Fire: "Underdeck an evil card (except a character)." A negate would do nothing here (Come and Fight has no ability, and a negated card's numbers still count); underdeck takes the card away. You put Pillar of Fire in your territory, open Come and Fight's card menu and choose Bottom of Deck (the card menu from lesson 3, with the gesture hint), and put Pillar of Fire in your discard pile. Goliath is 12/12 again: 14 beats 12. They hold nothing more; Win Battle. **1-0.** Then BaboonyTim points out Son of God in your hand ("Rescue a Lost Soul."): you could play it now, but it cannot be negated and works at any time, so many players keep it for the soul that wins the game. Hold it.
2. **Them: a Dominant on their turn, and no block needed.** They draw three and put The Twelve-Fingered Giant (6/12) in their territory (Next after it lands). Abishai (8/8) attacks from hand. Your only Evil Character in hand is Pharaoh's Butler (1/2), who cannot stop him. BaboonyTim: you don't need a block, and a Dominant works on their turn too. He reads Christian Martyr, an evil Dominant (grim reaper icon): "Discard a Hero." Good or evil, either player can play any Dominant. You put it in your territory, discard Abishai (either discard pile accepted, as lesson 3 does), and put Christian Martyr in your discard pile. That leaves them nobody in battle, so they have Special Initiative, but no interrupt or negate can touch a Dominant. BaboonyTim: a Dominant can go in on any turn, in battle or out, with or without the initiative; just not before the first turn, or while another card is still doing what it says. Abishai is gone, so their rescue attempt is over; they end their turn.
3. **You: a Dominant in battle, answered by theirs.** You draw Angel of the Lord, Tall Egyptian, Ruthless. Samson attacks from your territory; the Giant blocks from their territory. A stalemate: Samson's 10 cannot beat 12, and the Giant's 6 cannot beat 10, so nobody would be rescued; they played last, so you may play (lesson 2's rule). You drew Angel of the Lord, the Dominant they used on you in lesson 2: "Discard an Evil Character." You put it in your territory and discard the Giant from the battle; the script puts Angel of the Lord in your discard pile. They have Special Initiative and no answer. Samson stands alone, so they play the Christian Martyr they have held since turn 2, and the script discards Samson. BaboonyTim: they kept it until their blocker was gone; you have Special Initiative now, and it cannot help against a Dominant. Samson is gone, and so is your battle: only one is allowed a turn. You choose End Battle. You still hold Son of God. **1-0.**
4. **Them: underdeck done to you, in battle.** They draw three. Benaiah (8/8) attacks from hand; you block with Tall Egyptian (9/9) from hand: 9 beats 8. They play Royal Parade (3/3): Benaiah 11/11, beats 9. You are losing: Ruthless (3/3) matches Tall Egyptian's brigade, 12/12, beats 11. They play Pillar of Fire, a good Dominant, and put Ruthless on the bottom of your deck: 9/9 against 11/11. You are losing and hold nothing that helps (Son of God rescues a soul; it cannot win a battle). Battle Lost; you give up a soul. **1-1.**
5. **You: holding pays.** You draw New Jerusalem, Jephthah, Hannah. BaboonyTim reads New Jerusalem: "Copy the last good Dominant played during this phase." You need three souls: a battle for one, then Son of God and New Jerusalem for two. Son of God waits until after the battle, because played in your battle it would be that battle's rescue. Eli (8/8) attacks from hand; their Philistines in hand are too small, so they let him through; Win Battle. **2-1.** Discard Phase: a Dominant works in any phase. You put Son of God in your territory and take a soul (**3-1**); the script puts Son of God in your discard pile. Then New Jerusalem: you put it in your territory; it copies Son of God, which is on top of your discard pile (order matters: a copy needs something played before it in the same phase), and you take another soul (**4-1**). The script discards New Jerusalem. Outro, hook for lesson 5 (Lost Souls), "Good game!"

### The decks (top first)

Learner (`LEARNER_DECK`):
- Deal: Lost Soul "Prisoner", Lost Soul "Shut Door"; hand Samson, Strength, Pillar of Fire, Son of God, Christian Martyr, Pharaoh's Butler, Gideon, Eli.
- Turn 3: Angel of the Lord, Tall Egyptian, Ruthless.
- Turn 5: New Jerusalem, Jephthah, the Rash, Hannah, Mother of Samuel.
- Never drawn: Egyptian Soothsayers, Samson's Strength, Egyptian Harvesters.

Opponent (`OPPONENT_DECK`):
- Deal: Lost Soul "Widow", Lost Soul "Lost Boy"; hand Goliath, Come and Fight, Abishai, The Twelve-Fingered Giant, Benaiah, Asahel, Joab, Hushai.
- Turn 2: Lost Soul "Captive", Christian Martyr, Philistine Governors, Servants of Achish.
- Turn 4: Lost Soul "Shepherds", Royal Parade, Pillar of Fire, Eleazar.
- Never drawn: David, Elhanan, Lahmi, No Blacksmiths in Israel, Ishbibenob.

Each seat has its own Pillar of Fire and Christian Martyr: names are unique within a seat's deck, as lesson 3's Sword is in both.

What each hand must and must not hold, so every line is true (the whole-script test checks these):
- Turn 1: Strength is the learner's only good enhancement (no Honey, no Ehud's Dagger); no Angel of the Lord (it would discard Goliath outright). Come and Fight is the opponent's only enhancement; it holds no Dominant (Christian Martyr would take Samson).
- Turn 2: Pharaoh's Butler is the learner's only Evil Character in hand (no Pharaoh, Hard Hearted: "Protected from lone heroes" would make a block that saves the soul). The opponent holds no interrupt or negate.
- Turn 3: the Giant is the only character in the opponent's territory; it holds Christian Martyr, no enhancement, and no other Dominant; Angel of the Lord is the learner's only answer to a stalemate (no good enhancement in hand).
- Turn 4: Ruthless is the learner's only evil enhancement; Royal Parade is the opponent's only good enhancement; the learner holds no Dominant but Son of God.
- Turn 5: the opponent holds no enhancement, no Dominant, and no blocker that beats Eli; its Land of Bondage holds three souls (Lost Boy, Captive, Shepherds).
- Hands are eight or fewer at each turn's end (learner 5, 4, 6, 4; opponent 6, 7, 6, 6; the test asserts it).

## Decisions and my calls (Tim can reverse)

- **Harvest Time and Burial sit out.** Harvest Time makes Lost Soul tokens, which the lesson table cannot create and which belong with lesson 5 (Lost Souls). Burial (underdeck Lost Souls) is a way of guarding souls from rescue, which is lesson 5's subject too; underdeck is taught here with Pillar of Fire, both ways.
- **The fourth soul is taken by New Jerusalem copying Son of God.** Tim's rule is that every lesson ends with Son of God; here Son of God takes the third and its own ability, copied, the fourth, because the roadmap names New Jerusalem and "when to hold Son of God", and holding it is what makes the copy possible. The last rescue line says so.
- **The learner discards its own Dominant on turns 1 and 2;** from turn 3 the script does it with a line, to keep the pace.
- **Five turns, not seven.** Lesson 3 runs about 14 minutes; the roadmap and Tim's earlier remarks favour shorter games.
- **No Pharaoh, Hard Hearted on turn 2,** as above.
- **Strategy lines are modest:** "many players keep it for the soul that wins the game" is a common habit, not a rule.

## Lines that carry the rules

Draft wording; the build may tighten it within the line rules (one or two sentences, at most 125 characters, the outcome and never the gesture, a named card in the preview).

- "Last time a negate stopped a card before it started. Today: Dominants, the cards nobody can stop."
- "This is the battle from your first game! Then Honey from a Lion won it. Today you hold Dominants instead." (preview Goliath)
- "A Dominant [lamb] is not played on a character. You play it from your hand, it does what it says, and it is discarded."
- "Negating Come and Fight would do nothing: it has no ability, and its numbers would still count. Underdeck takes it away."
- "You also hold Son of God. Under its picture it says: Rescue a Lost Soul."
- "You could play it now. But it cannot be negated and works at any time, so many players keep it for the soul that wins the game."
- "You don't need a block to stop him. And a Dominant can be played on their turn too."
- "Christian Martyr is an evil Dominant [reaper]. Under its picture it says: Discard a Hero."
- "Good or evil, either player can play any Dominant."
- "That leaves them nobody in battle, so they have Special Initiative. But no interrupt or negate can touch a Dominant."
- "A Dominant can go in on any turn, in battle or out, with or without the initiative."
- "Just not before the first turn, or while another card is still doing what it says."
- "Neither can beat the other: Samson's 10 cannot beat 12, and the Giant's 6 cannot beat 10. Nobody would be rescued."
- "They played last, so you may play." (as lesson 2 words it)
- "They play Christian Martyr, on your turn! Under its picture it says: Discard a Hero."
- "They kept it until their blocker was gone. You have Special Initiative now, but it cannot help against a Dominant."
- "Samson is gone, and so is your battle: only one is allowed a turn."
- "They play Pillar of Fire, a good Dominant [lamb]. They put Ruthless on the bottom of your deck, numbers and all."
- "Son of God rescues a soul. It cannot win a battle." (turn 4, to answer "why not play it now?")
- "New Jerusalem is a good Dominant [lamb]. Under its picture it says: Copy the last good Dominant played during this phase."
- "You need three souls: a battle for one, then Son of God and New Jerusalem for two."
- "Played in your battle, Son of God would be that battle's rescue. Played after it, it rescues a soul of its own."
- "Your battle is over. A Dominant works in any phase, even this one."
- "New Jerusalem copies Son of God, on top of your discard pile: Rescue a Lost Soul."
- Outro: "That is the game! Once a Dominant is played, no prevent, interrupt or negate can stop it." / "Next lesson is all about Lost Souls. Good game!"
- End screen `learned`: "Dominants", "Any turn", "Holding Son of God", "New Jerusalem" ("You learned: ..." is 70 characters; the test caps it at 80).

## What the software needs

1. **A script action `underdeck`** (`OpponentAction` in `types.ts`): a card in play goes to the bottom of its owner's deck, to act out an underdeck the opponent carries out. Runner: `resolveAction` (look up the card) and `isApplied` (card in a deck, back with its home seat). Driver: `DriverAction` `{ type: 'underdeck'; cardId }` planned as `moveCardToBottomOfDeck` (the reducer already exists, `LessonReducers`, and sends a card to its original owner's deck; its comment says only the fast-forward calls it, to be updated). The test table model already implements `moveCardToBottomOfDeck`.
2. **The script's idea of each deck follows an underdeck.** `scriptAt` adds a card underdecked by an `underdeck` action or a `bottom-of-deck` menu item to the bottom of its home seat's deck, so `expectedDeck` matches the table (lesson 3's "stray card before every step" test compares the learner's deck with it, and Ruthless lands in the learner's deck on turn 4). `deckRepairs` then expects the card at the bottom, where it is. Lesson 3's tests must still pass unchanged apart from any assertion of the opponent's expected deck.
3. **Two line icons** in `LINE_ICONS`: `goodDominant` (`/filter-icons/Good Dominant.png`, lamb) and `evilDominant` (`/filter-icons/Evil Dominant.png`, grim reaper). `TutorBubble` reads the map generically.
4. **Cards:** add Pillar of Fire, Christian Martyr, New Jerusalem to `cardNames.ts`, pull them (`make pull-beginnings`), add constants in `cards.ts`. `cards.test.ts` already checks that no lesson card name has right-click abilities in the catalog registry.
5. **The lesson:** `app/learn/lessons/dominants/lesson.ts` (id `dominants`), with `__tests__/lesson.test.ts` and `__tests__/wholeScript.test.ts` modelled on lesson 3's. `refsOf` in the new test handles `underdeck`. `leavesBattleByAbility` names Abishai (turn 2), the Giant and Samson (turn 3); the whole-script test expects `byAbility` = Abishai, Giant, Samson and `defeated` = Goliath, Tall Egyptian.
6. **Banner:** an emptied battle zone falls back to the table's "<attacker> attacking" line (`MultiplayerCanvas.tsx`), which is acceptable; the Special Initiative steps carry their own banner as lesson 3's do ("Special Initiative: Opponent" / "Special Initiative: You").
7. **Registry:** the fourth `COURSE` place gets the script and `minutes: 12`. Lesson 3's end screen then offers "Next lesson" in place of "Coming soon".
8. **Docs:** this file; the roadmap's status rows.

No game-server change is expected: moving cards on the opponent's turn (the gate and `move_card` have no turn check), discarding an opponent's card from battle, Bottom of Deck from the card menu and setting the phase already exist.

## Not in this lesson

Harvest Time and Burial (lesson 5). Deck-building limits on Dominants (lesson 13). Free choices and branching (intermediate lessons).

## Checking it

`vitest` over `app/learn`, `app/play/lesson`, `app/shared`; `tsc`; the whole-script test plays the lesson on the in-memory table with the battle checks. A browser walk to the end screen at 1440x900 with a mouse and a spot check at 844x390 with touch, including: Pillar of Fire put in the learner's territory while a battle is open (turn 1; on touch that strip is about an eighth of the stage height), the card menu on Come and Fight (an enhancement lying on Goliath), Christian Martyr played on the opponent's turn, the opponent's underdeck of Ruthless, and the two rescues without a battle. A reload mid-lesson.
