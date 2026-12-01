# Learn to Play, lesson 5: Lost Souls

Plan for the fifth lesson, written 2026-11-30 from the course roadmap (`2026-11-28-learn-roadmap.md`, agreed with Tim, the site owner). Builds on lessons 1 to 4 (`app/learn/lessons/firstBattle/`, `bandAndNegate/`, `interruptAndPrevent/`, `dominants/`). Read lesson 4's design (`2026-11-28-learn-lesson-4-design.md`) for the rules every lesson follows; they are summed up under "House rules" below.

Tim proposed nothing of his own for this lesson. He was shown a five-turn outline on 2026-11-28 and on 2026-11-30 said: "Have adversary sign off on the lesson and common sense things before building it out". So an adversarial reviewer signs this plan off in his place, checking the rules and whether each move makes sense to a player, before anything is built.

**Revision 2** takes in that reviewer's first pass (6 blocking, 10 advisory, all taken):
- Sold into Egypt comes in the turn 3 draw, not the deal: in hand on turn 2 it would make giving up Prisoner look silly.
- Turn 4's attacker is Benaiah again. "Joab gets past Not by Might" was false: the defender chooses the soul, and Hungry was there to give.
- The captured Hero is Gideon's 300, the smallest. Samuel's ability is not used up: it happens every time he enters battle.
- Hungry is drawn before the third card, so its own draw takes the next card and not Hungry.
- No Dominant in either hand except the learner's Son of God (and Harvest Time on turn 5).
- Tokens come from the table's existing "spawn a Lost Soul" server action: no game server change.
- The missing software work is listed (card test exemptions, tokens sharing a name, the soul limit in three more places, a step that discards Butler).
- Ruled: an enhancement does not raise a Hero's strength for Not by Might.
- New lines: the search-then-shuffle, why Son of God is kept past Alone, and that capture is usually done to you.

**Revision 2.1** takes in the second pass (3 blocking line fixes, after which the reviewer signs off with no further review; 7 advisory, all taken): the chooser refusal is two sentences, the stalemate line names its numbers, the capture is of "your smallest Hero in play"; a line says why they keep Hardened; tokens get a card preview from the table row; the opponent puts Heroes in its territory to stay at eight; no Evil Character the opponent holds on turns 3 and 5 can band; the driver gets a real `spawnLostSoul` call; Hungry's line reads the card; two page numbers corrected.

## What it teaches

The roadmap: "bringing Lost Souls out of a deck, guarding them from rescue, and souls with their own abilities." Lesson 4's outro already promises it ("Next lesson, Lost Souls").

New to the learner, about thirteen items. That is fewer than lessons 1 to 4 carried (the course research of 2026-11-28 counted 15 to 33 a lesson, against about 11 first planned). Each is shown once on the table unless marked:

1. A battle with no soul to rescue is a battle challenge; it becomes a rescue attempt once a soul is there.
2. An ability can bring a soul out of a deck (Samuel). Taking a card from a deck means searching it, then shuffling.
3. A Lost Soul can be protected from rescue (twice: Not by Might, Alone; Hardened is the third).
4. A protection can carry a condition: strength 7 or more.
5. A protected soul cannot be given up to a rescuer it is protected from (turn 2). On turn 5 the opponent keeps Hardened by choice, because no Dominant can take it.
6. A soul's ability can happen when it is put in play, as when it is drawn, after the draw (Hungry).
7. A soul protected from a lone Hero needs a band (banding was taught in lesson 2).
8. Capture, which is usually done to you; here you capture your own Hero.
9. A captured person in a Land of Bondage counts as a Lost Soul.
10. A protection that lasts until end of turn.
11. Tokens: a Dominant can create Lost Souls.
12. Harvest Time gives both players souls, so you play it when you can finish first.
13. Protected from Dominants: Son of God cannot take it.

## The rules it rests on

REG 11.1, page numbers as printed. The PDF is `DOCS.reg` in `lib/resources.ts`.

- **A battle with no soul.** "A battle is a battle challenge while ... No Hero in battle has access to a Lost Soul ... A battle that is a battle challenge because no Hero in battle has access to a Lost Soul may become a rescue attempt if anything happens that results in a Hero in battle having access to a Lost Soul" (Battle Challenge, p. 93). "A rescue attempt is successful if the Hero(es) win the battle and have access to a Lost Soul" (Rescue Attempt, p. 119). No line calls Samuel's attack a rescue attempt before the soul lands.
- **Where a soul from a deck goes.** "When a Lost Soul is drawn it is put in the owner's Land of Bondage" (Draw, p. 42): a soul goes to its owner's Land of Bondage, so the one Samuel plays from their deck lands in theirs.
- **Abilities on characters activate when they are played in battle**, and a character is played whenever it is put in battle (Ability Activation Order, p. 16; Activate, p. 91; Play, p. 116). Samuel's ability happens as he attacks, before any block, and would again on any later attack.
- **Taking a card from a deck is a search.** "An ability that targets a card in a deck ... that is not in a specific location in that pile, includes a search effect of the pile for the target." "When a deck is searched, shuffle the deck after the search" (Search, p. 76).
- **Drawing a soul.** "Each Lost Soul drawn must be put in that player's Land of Bondage and a new card is drawn to replace it, until three cards except Lost Souls have been drawn. After the three cards have been drawn, the player may reveal any number of star cards drawn ... then the special ability of any Lost Souls drawn activate" (Draw Phase, p. 103). Hungry's draw comes after the three.
- **Protected souls.** "A Lost Soul that is protected from cards cannot be rescued by any cards it is protected from, neither by an ability on or used by that card nor during battle resolution." "The phrase 'protect X from rescue' means 'protect X from rescue by cards', unless it lists a category or categories of cards it is protected from" (Immune and Protect, p. 52-53).
- **The defender chooses the soul.** "If the rescue attempt is successful, the defender surrenders a Lost Soul" (Battle Resolution step 4, p. 95; `BattleResolutionUI.tsx` already lets the Type 1 defender pick). A protected soul is not a legal pick for a rescuer it is protected from (p. 52).
- **Not by Might and enhancements.** "Numbers on an Enhancement support the character that used it, but do not change the numbers of the character" (Enhancement, p. 105); a card's numbers are the numbers in its icon box (Numbers, p. 113). Battle resolution step 1 (p. 95) adds enhancement numbers to settle the battle; it does not rewrite the Hero's strength. So an enhancement never takes a Hero to "strength 7 or more"; only an ability that increases strength could. The roadmap note saying otherwise is corrected. The lesson does not teach it either way.
- **Alone.** "A character is alone when there are no other characters on the same side of the battle" (Alone, p. 92). A band may bring a Hero in from "territory or the hand" (Band, p. 27).
- **Ties.** A character is defeated when the opposing strength is greater than or equal to its toughness (Mutual Destruction, p. 112).
- **Capture.** "A capture effect transforms a character into a captured character and moves it to a different location where it is held captive." "Unless otherwise specified, targets are moved to the Land of Bondage of the player carrying out the capture effect." "When a character is captured, all cards equipped to ... that character are discarded" (Capture, p. 32). "Captured humans are Lost Souls as well as captured characters while they are in a Land of Bondage" (Captured Character, p. 98). So Sold into Egypt puts the learner's own Hero in the learner's own Land of Bondage, where its protection covers him too, until the end of turn 4.
- **Failed rescue, successful block.** When the attacker wins but no soul can be rescued, the rescue attempt fails and the block counts as successful (p. 96, p. 119).
- **Enhancements need a character that can use them.** "An Enhancement must be played on or equipped to a character that can use the Enhancement, usually by matching one of the character's brigades" (Enhancement, p. 105). Sold into Egypt is pale green, so the learner needs a pale green Evil Character in battle to play it.
- **Tokens.** "A create a token effect creates a token of a specified card type and puts it in a location." "Unless otherwise specified, tokens are generic" (Create a Token, p. 38). "Tokens and captured characters are meek by default" (Meek, p. 112).
- **Dominants** (taught in lesson 4): either player, any time on the active player's turn, cannot be negated, discarded after use (Dominant, p. 103). Hardened's "Protect this Lost Soul from rescue by Dominants. Cannot be negated." keeps Son of God off it.

## The cards

From the Beginnings Forge set (id `14ccbbd3-5544-4dc1-9dde-51ae77f1f7de`), checked against the live Forge rows on 2026-11-30. Already pulled into `beginnings.generated.json`: Samuel, Gideon, Gideon's 300, Honey from a Lion, Pharaoh's Butler, Son of God, Benaiah, Philistine Archer, the plain souls, and fillers. To be pulled (`cardNames.ts` + `cards.ts`, `make pull-beginnings`):

| Card | Type | Text | Reference |
|---|---|---|---|
| Harvest Time | Dominant (good) | Create three Lost Soul tokens in each player's Land of Bondage. | John 4:35 |
| Sold into Egypt | EE, Pale Green, no numbers | Capture your hero to protect Lost Souls from rescue until end of turn. | Genesis 39:1 |
| Lost Soul "Not by Might" | Lost Soul | Protect this Lost Soul from rescue by Heroes with strength 7 or more. | Zechariah 4:6 |
| Lost Soul "Hungry" | Lost Soul | If put in play, you may draw 1. | Luke 15:16 |
| Lost Soul "Alone" | Lost Soul | Protect this Lost Soul from rescue by a lone Hero. | Ecclesiastes 4:10 |
| Lost Soul "Hardened" | Lost Soul | Protect this Lost Soul from rescue by Dominants. Cannot be negated. | Hebrews 3:15 |

Numbers used: Samuel 4/4 ("Play a lost soul from opponent's deck."), Gideon 6/6, Gideon's 300 3/3 ("May band to Gideon."), Honey from a Lion 2/2 (gold GE), Pharaoh's Butler 1/2, Benaiah 8/8, Philistine Archer 3/5 ("May band to a Philistine."; it never has a Philistine beside it, so no line reads that). Son of God is the lessons' printing ("Rescue a Lost Soul.", Forge id `3f04a135-...`).

**Tokens.** The table's existing `spawn_lost_soul` reducer (`spacetimedb/src/index.ts`, "Reducer: spawn_lost_soul") makes a token Lost Soul in any player's Land of Bondage: with testament `NT` it is `Lost Soul Token "Harvest" [John 4:35]`, `isToken`, art `/gameplay/nt_soul_token.png` (BaboonyTim's sad-monkey Lost Soul). Six calls, three per seat, make Harvest Time's tokens. No new card, no `CARD_ABILITIES` entry, no game server change.

**Cast.** Samuel and Gideon are gold and Sold into Egypt is pale green, so the learner is gold Judges with pale green Egyptians, as in lessons 1 to 3; the opponent is purple mighty men with black Philistines. No red, no evil gold (Tim's rule).

## Shape

Same format as lessons 1 to 4: a whole game, heavily scripted (every learner step allows exactly one move), first to four Lost Souls, the last taken by Son of God. Learner goes first and skips the draw. **Five turns**, about 12 minutes. Ends **4-1**.

## The game

1. **You: nothing to rescue, so bring a soul out.** Their Land of Bondage is empty, so a battle now would rescue nobody. Samuel (4/4) attacks from hand. His ability ("Play a lost soul from opponent's deck."): the script takes Lost Soul "Lost Boy" from deep in their deck and puts it in their Land of Bondage. Line: "In a real game you look through their deck, then shuffle it." Now Samuel can rescue. They block with Philistine Archer (3/5): Samuel's strength 4 cannot beat its toughness 5, and its strength 3 cannot beat his toughness 4. A stalemate would keep their soul. You play Honey from a Lion (2/2, gold, matches Samuel's brigade): strength 6 beats toughness 5. Win Battle; they give up Lost Boy. **1-0.**
2. **Them: Not by Might guards a soul.** Your Land of Bondage holds Lost Soul "Not by Might" and Lost Soul "Prisoner" (dealt). They draw Lost Soul "Alone" (to their Land of Bondage, replaced). Benaiah (8/8) attacks from hand. Your only Evil Character in hand is Pharaoh's Butler (1/2): his toughness 2 cannot hold Benaiah's strength 8, so you let him through. Battle Lost. You choose the soul: Not by Might is protected from Heroes with strength 7 or more, and Benaiah's is 8, so you give up Prisoner (the chooser refuses Not by Might, with its own line). **1-1.**
3. **You: Hungry, and a band for Alone.** Your draw: two cards, then Lost Soul "Hungry" (to your Land of Bondage, replaced), then the third card. Sold into Egypt is one of the three. After the three, Hungry's ability: "If put in play, you may draw 1." You draw one more. Their only soul is Alone: "Protect this Lost Soul from rescue by a lone Hero." Son of God could take Alone (it is not a Hero), but you keep it for your winning soul, as in lesson 4. Gideon's 300 (3/3) attacks from hand and bands to Gideon (6/6), who joins from your hand: 9/9 together. Nothing they have can stop a band with strength 9 and toughness 9, so they do not block. Win Battle; they give up Alone. **2-1.**
4. **Them: capture, to save your souls.** They draw Lost Soul "Hardened" (to their Land of Bondage, replaced). Benaiah (8/8) attacks from their territory. Your souls: Not by Might, which he cannot take, and Hungry, which he can. You block with Pharaoh's Butler (1/2) from hand. He cannot win, but with a pale green character in battle you can play a pale green enhancement. Sold into Egypt: "Capture your hero to protect Lost Souls from rescue until end of turn." Capture is usually done to you, by an opponent's card; here you do it to your own Hero to save your souls. You capture your smallest Hero in play, Gideon's 300 (3/3): he goes from your territory to your Land of Bondage, where a captured person counts as a Lost Soul. Benaiah's strength 8 beats Butler's toughness 2: you discard Butler. Benaiah wins, but every Lost Soul is protected until the end of this turn, so he rescues nobody; the script ends the battle. **2-1.**
5. **You: Harvest Time, and Son of God past Hardened.** You draw Harvest Time and two others. You need two souls. Their only soul is Hardened, which Son of God cannot take; a battle could rescue it, but then Son of God would have nothing left. Harvest Time: "Create three Lost Soul tokens in each player's Land of Bondage." It gives them three souls to rescue too, but you can win this turn, before they get the chance. You put it in your territory; the script creates the six tokens and discards it. Gideon (6/6) attacks from your territory. Nothing they have can beat his toughness 6 or hold his strength 6, so they do not block. Win Battle; they give up a token and keep Hardened, because no Dominant can take it. **3-1.** Discard Phase: Son of God; you put one of their tokens in your Land of Redemption (Hardened is refused, with its own line). **4-1.** Outro, hook for lesson 6 (Protect), "Good game!"

### The decks (top first)

Exact cards are the builder's to settle under the constraints below; this is the shape.

Learner (`LEARNER_DECK`):
- Deal: Lost Soul "Not by Might", Lost Soul "Prisoner"; hand Samuel, Honey from a Lion, Gideon, Gideon's 300, Son of God, Pharaoh's Butler, Hannah, Mother of Samuel, and one more gold Hero with no ability text.
- Turn 3: card A, card B, Lost Soul "Hungry", card C (Sold into Egypt is A, B or C), then card D for Hungry's draw.
- Turn 5: Harvest Time and two others.
- Never drawn: fillers.

Opponent (`OPPONENT_DECK`):
- Deal: no Lost Soul; hand Benaiah, Philistine Archer, and purple fillers.
- Turn 2: Lost Soul "Alone", three cards.
- Turn 4: Lost Soul "Hardened", three cards.
- Never drawn, with Lost Soul "Lost Boy" among them (Samuel's search).

What each hand must and must not hold (the whole-script test checks each):
- Every turn: the opponent holds no Dominant. The learner holds no Dominant but Son of God until turn 5, when Harvest Time is drawn.
- Turn 1: Honey from a Lion is the learner's only good enhancement. Philistine Archer is the opponent's only Evil Character in hand and it holds no evil enhancement.
- Turn 2: Pharaoh's Butler is the learner's only Evil Character in hand, and the learner holds no evil enhancement.
- Turn 3: no Evil Character in the opponent's hand or territory has strength 9 or more or toughness 10 or more (a tie defeats, so toughness 9 falls to the band's 9), and none can band. Its Land of Bondage holds exactly Alone.
- Turn 4: Pharaoh's Butler is the learner's only Evil Character in hand, Sold into Egypt its only evil enhancement. The opponent holds no enhancement (since the 2026-11-30 revision, Zipporah is drawn in place of Shields of Gold). The learner's Land of Bondage holds exactly Not by Might and Hungry before the capture.
- Turn 5: no Evil Character in the opponent's hand or territory has strength 6 or more or toughness 7 or more, and none can band. Its Land of Bondage holds exactly Hardened before Harvest Time.
- Hands are eight or fewer at each turn's end, both seats. The learner's: 6, 6, 8, 6, 7. The opponent's: 7 after turn 1; on turn 2 it draws to 10 and Benaiah leaves its hand; on turn 4 it draws to 11 and Benaiah attacks from its territory. It puts cards in its territory to end each of its turns at eight or fewer: purple Heroes for the most part (they cannot block), any Evil Character among them meeting the turn 3 and turn 5 limits. Several placements in one turn are one opponent step with several actions, not a stop each.

## Decisions and my calls (Tim can reverse)

- **Convert (Priests of Dagon) is left out.** It guards souls by sacrificing your own Hero, as Sold into Egypt does; two of the same idea is too much in one beginner lesson. The roadmap moves convert to "later, not yet placed".
- **Capture stays** (the roadmap places it here and again in lesson 6 with Captain Potiphar). Moving it all to lesson 6 would take three items off this lesson; that is Tim's call.
- **Wool Fleece is left out**: it is an Artifact, lesson 7's subject. **Exposed, Rich Fool, Oppressed are left out**: Hungry stands for "a soul with an ability", and Oppressed needs the Reserve (lesson 7). **Burial is not brought back**: lesson 4 taught it.
- **The script carries out Samuel's search** and picks the soul; one line says that in a real game you look through the deck and shuffle it. The script does not shuffle (a real shuffle would break the scripted draws, and the learner never sees the deck's order).
- **The script creates Harvest Time's tokens** after the learner plays it.
- **The tokens use the existing NT soul token art**, the cartoon BaboonyTim soul, not the harvest painting (that one would need a server change).
- **The battles on turns 3 and 5 are unblocked**: the lesson is about souls, not numbers, and each non-block has a reason in a line.

## Lines that carry the rules

Every other line keeps the house rules; these are the ones the rules hang on (drafts, the builder may tighten):

- "Their Land of Bondage is empty. A battle now would rescue nobody."
- "Samuel says: Play a lost soul from opponent's deck." / "In a real game you look through their deck, then shuffle it."
- "Now there is a soul, so Samuel can rescue it."
- "Samuel's strength 4 cannot beat the Archer's toughness 5, and its strength 3 cannot beat his toughness 4." / "A stalemate would keep their soul."
- "Not by Might is protected from Heroes with strength 7 or more. Benaiah's strength is 8." / chooser refusal: "Benaiah's strength 8 is 7 or more, so he cannot take Not by Might. Give up Prisoner."
- "Hungry came up in your draw and was replaced." / "After the draw, its ability. Under its picture it says: If put in play, you may draw 1."
- "Alone is protected from a lone Hero. Two Heroes together can rescue it."
- "Son of God could take Alone. Keep it for your winning soul."
- "Capture is usually done to you. Here you capture your own Hero to save your souls."
- "A captured person in your Land of Bondage counts as a Lost Soul."
- "Benaiah wins, but your souls are protected until end of turn. He rescues nobody."
- "Hardened is protected from Dominants, so Son of God cannot take it." / "They keep Hardened: no Dominant can take it."
- "Harvest Time gives them three souls too. But you can win this turn."
- Son of God refusal: "Son of God cannot take Hardened. Take one of their tokens."
- End screen `learned` (cap 80 with "You learned: "): "Bringing souls out", "Protected souls", "Capture", "Harvest Time".

## House rules (from lessons 1 to 4; the lesson tests enforce most)

- Lines: one or two short sentences, 125 characters at most (Tim's own lines up to 140, listed in the test's `OWNERS_LINES`). Aim shorter: the course research measured a 15-word median, against 8 to 11 that holds attention.
- Name the outcome, never the gesture ("Put him into battle", not "Drag"). A card named in a line is shown in the preview, Lost Souls with abilities included. A must-read line comes before the line that rings the card the next `do` step moves.
- Name both numbers in every comparison ("Benaiah's strength 8 beats Butler's toughness 2"). "Beat", not "reach". No coined phrases. "Matches the brigade of" for brigade lines. Enhancements carry their icon where first named (good book, evil skull); Dominants their lamb or reaper.
- Heroes in a row along the top of a territory, Evil Characters in a row below.
- Every block that cannot win, and every non-block, has a reason in a line.
- No line says an ability is used up.
- Banned phrases: "so say so", "it will keep", "go with the battle".
- End screen `learned`: three to five items.

## What the software needs

No game server change.

1. **A soul from anywhere in a deck to its owner's Land of Bondage.** New script action (for example `soulFromDeck { card }`): the driver calls `moveCard` to `land-of-bondage` for that seat; the script's idea of the deck drops the card (`takenFromDecks` in `lessonRunner.ts`). A lesson test checks it is a Lost Soul in that seat's deck at that step.
2. **The soul chooser limited to named souls.** `Allowance.souls?: CardRef[]`, the souls the learner may give up at this step. It reaches every place a soul is picked:
   - the gate: `canPickSoul(cardId)` (`BattleResolutionUI.tsx` calls it with no argument today; `MultiplayerCanvas.tsx` builds it), and `judgeGatedCall`'s `surrenderSoul` check in `lessonGate.ts`, which today looks only at the control;
   - a refused pick reports `LessonDenied` with the card, so `notThisCard` can answer Not by Might;
   - `actAsLearner` (`useLessonRunner.ts`, the development fast-forward) and `learnerActs` (`runner/__tests__/playLesson.ts`), which today give up the first soul in the Land of Bondage (Not by Might is dealt first, and `surrender_soul` does not check protection).
3. **Harvest Time's tokens.** A new script action (for example `soulTokens { seat, count }`) calls `spawn_lost_soul` through a new `spawnLostSoul` entry in `LessonTableActions` (`app/play/lesson/LessonLayer.tsx`) and client.tsx's implementation, returning a promise that settles once the token row arrives, like the other entries (`useGameState's` `spawnLostSoul` returns nothing). It calls the reducer with testament `NT` and that seat's player id as `targetPlayerId` (pass it for both seats: without a card id the server's sender lookup cannot tell the lesson's two seats apart). Its "already applied" check counts the tokens already in that Land of Bondage, so a reload mid-step does not make six more. The in-memory table (`app/learn/runner/tableModel.ts`) learns to spawn them. Check that the chooser's `eligibleSouls`, `isLostSoulRow`, `redeemedSoulCount` and the runner's `soulsRedeemed` all take a `TOKEN_LS` row as a soul (real games already use this token).
4. **Tokens sharing a name in the runner.** Three tokens per seat have one name. A step names a token by that name and means any of them that fits: `indexCards` (keeps the last card per name), `findCard` (the first), `resolveTarget`, `buildGate` (list every matching card id), `isApplied`, and `chooseSoul` (a token still in the Land of Bondage) all handle it. A token is in no deck: the deck and character lookups (`isCharacter`, `deckRepairs`, the stray-card repair) must not trip on it. The lesson test "refer only to cards in that seat's deck" allows the token's name.
5. **Capture as a learner move**: Gideon's 300 from the learner's territory to the learner's Land of Bondage. Check in a browser that the table accepts a Hero dropped there and that the runner does not "repair" it back.
6. **Turn 4's ending**: a step where the learner discards Butler (as lesson 4's `discard-blocker`), because `endBattle` sends every character in battle home (`runBattleAutoReturn`); then the script ends the battle (`concedeBattle as: 'attacker'` calls `endBattle`; it reads oddly for a win, so a comment or a clearer alias).
7. **`lessons/__tests__/cards.test.ts`**: "numbers on every character and enhancement" fails on Sold into Egypt, which has none. Exempt an enhancement whose numbers are blank and whose ability is not. `battleMath.ts` already counts blank numbers as 0.
8. **Previews.** The lesson test's preview check includes Lost Souls that have an ability. A token is in no deck, and `LessonLayer.tsx` looks the preview card up by name in the lesson decks: let it fall back to the table row (its image and name) so a line about a token can preview it.
9. **Cards, script, tests**: `cardNames.ts`, `cards.ts`, `make pull-beginnings`; `lostSouls/lesson.ts`, `__tests__/lesson.test.ts`, `__tests__/wholeScript.test.ts`; the `COURSE` entry in `registry.ts` gets the script (minutes 12).
10. **Docs**: this file; the roadmap (lesson 5 built, convert unplaced, the Not by Might note corrected).

## Not in this lesson

Convert, Wool Fleece and Artifacts, the Reserve, Sites, star abilities, a release effect (getting a captured Hero back), the opponent rescuing a captured Hero, an enhancement against Not by Might.

## Checking it

`vitest` over `app/learn`, `app/play/lesson`, `app/shared`, `lib/cards`; `tsc`; the whole-script test plays the lesson on the in-memory table. A browser walk at 1440x900 with a mouse, and at 844x390 with touch: Samuel's soul arriving in their empty Land of Bondage, the chooser refusing Not by Might, Hungry's draw, the band, Gideon's 300 dropped in your own Land of Bondage, the six tokens, Son of God refusing Hardened. A reload mid-lesson, including mid-turn 5 after the tokens appear.

Phone pass (844x390, touch) on turn 5, with six cards in your Land of Bondage and four in theirs: every card in both is visible enough to tell apart and opens its preview on a tap; neither Land of Bondage covers the hand, the turn bar or the battle buttons; the Son of God move (a token from their Land of Bondage to your Land of Redemption) can be done by tap; tapping Hardened brings its refusal line. A failure here is fixed before the PR, or written in the PR as known with a screenshot.
