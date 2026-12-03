# Learn to Play, lesson 6: Protect

Plan for the sixth lesson, written 2026-12-02. It is the first **Intermediate** lesson in the course roadmap (`2026-11-28-learn-roadmap.md`). It builds on lessons 1 to 5 (`app/learn/lessons/firstBattle/`, `bandAndNegate/`, `interruptAndPrevent/`, `dominants/`, `lostSouls/`). Lesson 5's design (`2026-11-30-learn-lesson-5-design.md`) has the house rules every lesson follows. They are summed up at the end of this page.

**Revision 2** takes in:
- Tim's second message (turn 2 and turn 4 reshaped, gray Herods, the harm nuance);
- a builder's questions: turn 4's two endings, Make Bricks on turn 5, Five Smooth Stones' target, both ways past protection on every route, a repeated trap, PR B, and the automatic Discard Phase.

**Revision 2.1** takes in the rules reviewer's pass on revision 1. It found 7 blocking problems and 13 advisory ones, and it confirmed every battle total and all five protection rulings.
- The fixes:
  - Special Initiative before Make Bricks' underdeck and after Five Smooth Stones;
  - "Cannot be prevented" reconciled with lesson 3;
  - harm defined, by alignment, before the turn 3 trap;
  - turn 5's Preparation closed to equipping Shields and to playing Stones;
  - Moses arrives after turn 2;
  - the phase bar can't skip past the step in hand;
  - Make Bricks' brigade line;
  - the turn 1 trap's numbers and line;
  - page numbers.
- Two of its findings were already gone in revision 2: the Sword route and the turn 4 Laban route.

**Revision 2.2** takes in the rules reviewer's second pass, on revision 2.1. It found 3 blocking problems, all in lines, and 11 advisory ones, all taken.
- The blocking ones:
  - Christian Martyr is an *evil* Dominant, so the harm example was backwards;
  - turn 3's harm line read "a good card hitting theirs";
  - turn 5's "Numbers would work too" was false for a 6/6 attacker.
- It confirmed every battle on turns 2 and 4 and that no later step breaks on any route.

**Revision 2.3** takes in the common-sense reviewer's pass, read on revision 2.1. It found 5 blocking problems and 14 advisory ones. Two of the blocking ones (Christian Martyr, the 6/6 numbers line) were already fixed in 2.2. The other three:
- **Turn 1's trap was not a trap.** Royal Parade, then the band, still wins 17 to 6. So it is now a catch, honestly worded. Royal Parade lands, BaboonyTim says it counts as zero and the band wins without it, and it goes back to hand to keep for later. Only that card goes back.
- **The rewinds landed too far back.** They went to the attack, replaying the same block and lines with identical 6/6 attackers. Both now rewind to the enhancement choice, and the battle stays open.
- **The Shields refusal gave a false reason.** It is now an honest guardrail.

Its advisory findings are taken, except where noted: one turn-start line instead of one per phase, fewer stacked lines, refusals for moves it found unhandled, no peeking at their hand, a nudge on turn 5, Evil Characters kept in hand, and "No giants today."

**Revision 2.4** takes in both reviewers' final checks. **Both signed off** once the one line they both flagged was fixed. That line was "One blocker is enough here.", which implied two blockers are allowed; it is now "A second blocker needs a band ability to join."

Their advisories are taken:
- turn 1's catch line names Royal Parade's strength;
- turn 3's bubbles before the choice are now block, numbers, harm by alignment, strategy;
- Royal Parade's line says why both would fall;
- "the numbers say", not "the chip says";
- no peeking on turn 5's Special Initiative;
- a "Next is Upkeep" phase refusal;
- the territory line doesn't imply Heroes in hand can't attack;
- leftovers cleaned up.

## What Tim asked for

Tim, 2026-12-02: "We want to start moving them off the guardrail and having them start to strategize and be able to make their own decisions while introducing more concepts. Let's focus on protect next."

**What happens on a bad choice.** He was shown three options:
1. It's caught before it lands.
2. It plays out, then gets undone.
3. It plays out and the game carries on.

He chose 2 for the protect traps, in the words he was shown: "Pharaoh blocks, the rescue fails, BaboonyTim explains, the cards go back and they try again. ... with option 1 everywhere else."

**Phases.** He asked, "and then the player needs to advance the phases right?" Yes. On their own turns the learner moves the phase bar and ends the turn.

**His second message, 2026-12-02:**
- "For their turn, if you block with a weaker character, let the opponent win the battle and point out how this might have been prevented if you blocked with a bigger character."
- "on their turn, if they attack with moses, have two character in our hand that we could block with. Have one be 'protected from lone heroes' and the other says 'While more than one hero is in battle, protect this card from Heroes'. Point out what evil character we should probably block with but let the one that's protected from multiple heroes die if they decide to just yolo that one."
- "Have then be gray versions of herod archelaues and herod agrippa (art is in the GoC version). We'll need to build more cards for this lesson, evil gray cards."
- "we need to introduce the nuance is harm is effect from something of opposite alignment. So a good card protected from harm would only be protected from special abilities from evil cards (not neutral or good cards). Idk how to do that before artifacts though..."

**What follows from those:**
- A bad block on the opponent's turn is **not undone**. The battle is lost and the game carries on (a "route", below). That is my reading of "let the opponent win the battle". He did not ask for the cards to go back there.
- **The harm nuance is taught in words on turn 3, with no Artifact.**
  - The line: "Abilities on evil cards harm your Heroes. Abilities on good cards don't."
  - The card that would show the "good cards don't" half on the table is Barak ("May band to opponent's hero"). That is lesson 8's card, so lesson 8 can show it.
  - Christian Martyr is an *evil* Dominant (lesson 4 says so), so it illustrates the other half: Bravery of David would stop even Christian Martyr.
  - Revision 2 had this backwards; the rules reviewer caught it.
- **A correction to Tim's reading, from the REG** (Harm, p. 109): a neutral card *an opponent controls* does harm. Only your own neutral cards do not. The lines stay on the good/evil part, which is true without that clause. Lesson 7 brings neutral Artifacts and can add the neutral case.

## Approaches considered

| | What happens on a bad choice | Cost | Used for |
|---|---|---|---|
| 1. Caught before it lands | Several moves count as right, and the game goes the same way after any of them. A bad one is refused with a reason. | Small: `anyOf` already exists. | Most steps. |
| 2. Plays out, then undone | The bad move lands, the opponent answers, the cost shows, BaboonyTim explains, the table goes back and the learner chooses again. | Medium: a short script plus a rewind. The runner already moves stray cards back to where a step found them, which is most of a rewind. | **Turn 3's protect trap, and turn 1's catch** (Tim's pick; turn 1 cannot honestly fail, see below). |
| 3. Plays out and carries on | Each choice gets its own continuation. | The full form, separate scripts to the end, is large. The form used here is short: a few steps for the choice, then **back to the one main script**. | **The opponent's turns 2 and 4** (Tim's second message). |

The short form of 3 and the trap of 2 are the same mechanism: a **route** is a few steps that run after a choice, and a trap is a route that ends in a rewind. Building one gives both (see "What the software needs").

## What it teaches

The roadmap says lesson 6 "Teaches: protect from harm, protect from a kind of card or a lone Hero, and the ways around it: banding, 'regardless of protect abilities', negating the protect."

Ten items, two of them partly review, which is below lessons 1 to 5 (13 to 33 each):
- Lesson 5 taught "Alone is protected from a lone Hero. Two Heroes together can rescue it." Item 2 echoes that wording.
- Lesson 3 read Five Smooth Stones' "Regardless of protect abilities" aloud and had the learner play Make Bricks.

1. **Protect.** Nothing a card is protected from can touch it. That thing's strength counts as zero against the card, and its abilities cannot target it. Sibbechai is protected from a kind of card (giants), said in one line. The lesson never says immune or ignore (Tim, 2026-12-02: "just protect and withdraw").
2. **Protected from lone Heroes** (Pharaoh, Hard Hearted). A band gets past it (turn 1). On turn 4 you use the same protection yourself (Herod Archelaus).
3. **A protection that switches on and off.** Herod Agrippa is protected only while more than one Hero is in battle. The Charioteers are protected only while an evil weapon is in battle (off on turn 3, on in turn 5).
4. **Read the ability, not just the numbers** (turn 4). Herod Archelaus, with less strength than Agrippa, is the right blocker against a lone Hero.
5. **Harm** means an ability on a card of the opposite alignment: evil hitting good, or good hitting evil. Evil cards harm your Heroes; good cards don't. This is defined on turn 3 before the trap, with Christian Martyr (an evil Dominant) as the example after it.
6. **Protect your own Heroes from harm** (Bravery of David), and play it *before* they need it (turn 3).
7. **Protection from harm stops abilities, not numbers** (turn 5).
8. **"Regardless of protect abilities"** gets through any protection (Five Smooth Stones, turn 5).
9. **Running your own turn.** The learner moves the phase bar (Draw, Upkeep, Preparation, Battle) and presses End Turn. The table moves to Discard by itself after a battle.
10. **Choosing for yourself.** Steps give a goal, not a card ("Rescue a soul"). The learner reads the table and picks; on the opponent's turns they pick the blocker and live with it.

Left out, and why, under "Decisions and my calls".

## How choices work in this lesson

From this lesson on, a learner step is one of four kinds:

- **Guided.** One move, as in lessons 1 to 5. Used when the lesson introduces something new: the first phase press, Loyalty of Jonathan's band.
- **Choice.** Several moves count as right, and the script goes the same way after any of them (option 1). Anything else is refused with a reason.
- **Route.** Every listed move is allowed, and each has its own few steps: the opponent's answer and BaboonyTim's lines. Then the lesson rejoins the main script. Used for the opponent's turns, where a weaker block loses the battle and BaboonyTim says what would have held (Tim's second message). Also used for lines that differ by route, as on turn 5.
- **Trap.** A route that ends in a **rewind**. One plausible move is wrong *because of protection*. It lands, the opponent answers as a real player would, and the cost shows. BaboonyTim says why, the table goes back to the start of the choice, and the learner chooses again (option 2).
  - A trap is never a punishment for something the lesson has not taught yet.
  - Made again after a rewind, it springs again, with the same lines.
  - It rewinds to the enhancement choice, not to the attack. The battle stays open, and only the cards the trap moved go back.
  - On turn 3, one line follows the rewind: "Your Hero is back. Choose again." (Turn 1's catch line already covers its own rewind; the Hero never left.)

There is **one real trap**, on turn 3, where Make Bricks makes the rescue fail. Turn 1 has a **catch**: a trap-shaped step where the card lands, BaboonyTim says why it doesn't help against Pharaoh, and only that card goes back, to keep for later (turn 1, step 4). There are **routes** on turns 2, 4 and 5. A learner who picks the right move first never sees a trap, and the lines that follow still say what the protection did.

**Turn 1 does not match the trap Tim picked.** His words were "Pharaoh blocks, the rescue fails". With Loyalty of Jonathan in hand, a lone Hero against Pharaoh can always still band, so the rescue never fails there. It only fails if the learner ends the battle, and the lesson does not offer that. Turn 3 is the trap where the rescue really fails.

## The rules it rests on

REG 11.1, with page numbers as printed. The PDF is `DOCS.reg` in `lib/resources.ts`.

- **Immune and protect** (p. 52).
  - "A card that is immune to or protected from cards cannot be targeted by the strength or an ability on a card to which it is immune to or protected from, nor on an Enhancement used by that card (if a character)."
  - "When comparing the strength of one character to the toughness of a second character that is immune to or protected from the first character, the strength of the first character is treated as zero."
  - "All immune and protect effects are interchangeable."
  - "An immune or protected card can be interrupted, prevented or negated."
  - So a lone Hero's strength counts as zero against Pharaoh or Herod Archelaus, and so does an enhancement that Hero uses (Royal Parade, Hands Held Up). Immune and protected are the same thing.
- **Alone** (p. 92). "A character is alone when there are no other characters on the same side of the battle." Once a second Hero bands in, neither is alone and Pharaoh's protection no longer applies to them. Herod Agrippa's protection is the reverse: it is on only while more than one Hero is in battle.
- **Band** (p. 27). A band can bring a Hero in from the territory or the hand (lesson 2).
- **Harm** (p. 109). "A card is harmed when it is targeted by an ability on a card of opposite alignment (a good card targeted by an ability on an evil card, or an evil card targeted by an ability on a good card) or when it is targeted by an ability on a neutral card an opponent controls ... Targeting an ability on a card (such as through prevent, interrupt, and negate) does not target the card, and therefore is not harm."
  - Harm:
    - Make Bricks' "Underdeck a hero" (evil) on the learner's Hero.
    - Five Smooth Stones' "Discard an evil card" (good) on the Charioteers.
    - Christian Martyr's "Discard a Hero" (an evil Dominant) on a good Hero.
  - Not harm:
    - Barak's "May band to opponent's hero" (good) on a good Hero. That is lesson 8's card.
    - Strength. A card protected from abilities "may be targeted by the strength or other effects on a card with that type of effect" (Immune and Protect, p. 52).
- **"Cannot be prevented"** (Immune and Protect, Clarifications, p. 53) is "not [a] protect effect, but rather [a] modifier". It stops a prevent, not a protect, so Make Bricks' "Cannot be prevented." does nothing against Bravery of David.
  - That fits lesson 3, where Make Bricks went through Jashobeam's Spear, which is a prevent. A line says so (finding B3).
- **Special Initiative** (p. 122; lessons 3 and 4). When an ability is removing a player's last character from battle, that player may play only an enhancement that interrupts or negates. The entry has no condition about who is losing, and in neither of this lesson's moments is that player losing.
  - On turn 3's trap, Bravery of David does neither, so it cannot be played once Make Bricks lands.
  - On turn 5, Five Smooth Stones gives the opponent Special Initiative, with nothing to use it on.
- **Regardless** (p. 23). "The phrase 'regardless of protect abilities' allows the modified ability to target any card that is immune or protected, even though it normally cannot."
- **Initiative** (p. 111).
  - "Initiative is always given to the player who is losing the current battle."
  - "When there is a stalemate or a mutual destruction, the player who did not play the last card in battle has initiative, but they must pass initiative if they do not play a card in battle."
- **Mutual destruction** (p. 112-113). "If a rescue attempt ends in this situation, all characters in battle are discarded, and the rescue attempt is successful."
- **Ties** (p. 112). A character is defeated when the opposing strength is greater than or equal to its toughness.
- **Weapons and equipping.**
  - Weapons may be "equipped to a warrior class character during a player's Preparation or Discard Phases".
  - "Equipping a weapon does not necessarily play the weapon and activate its special ability" (Weapon, p. 128; Equip, p. 44).
  - A warrior "may retain one weapon class Enhancement outside of battle" (Warrior, p. 128).
  - An Enhancement "equipped to a character that enters battle" goes in with him (Used By, p. 127). So an equipped evil weapon *is* in battle when the Charioteers block.
- **Dominants** (lesson 4). Either player may play one on either player's turn. On the other player's turn it takes Action Priority (p. 90), which PR B teaches.
- **Turn and phases.**
  - "A turn begins with the Draw Phase and progresses through the Upkeep Phase, Preparation Phase and Battle Phase before ending with the Discard Phase" (Turn, p. 125). Only an ability can return to an earlier phase (Begin a New Phase, p. 29), so the lesson refuses a backward phase move.
  - "Only one battle per turn is allowed" (Battle Phase, p. 94).
  - Preparation: put characters in territory, equip a weapon to a warrior there (p. 117).
  - Discard: the hand comes down to eight or fewer (p. 102). The table moves Battle to Discard by itself when a battle ends (`end_battle`, `surrender_soul`), and a line says so.
  - Draw: the table draws the new player's three cards when a turn ends (`end_turn`), so the learner's turn starts with them drawn.
  - Upkeep counts turns for set-aside and similar effects (p. 126). Nothing uses it today, and one line says so.

## The cards

From the Beginnings Forge set (id `14ccbbd3-5544-4dc1-9dde-51ae77f1f7de`), checked against the live Forge rows on 2026-12-02.

**New cards** (four gray Evil Characters, made with the `beginnings-card` skill and seeded as drafts):

| Card | Numbers | Text | Art |
|---|---|---|---|
| Herod Archelaus | 9/10, Warrior | Protected from lone heroes. | GoC `208-Herod-Archelaus-R` (Tim's pick) |
| Herod Agrippa | 11/9, Warrior | While more than one Hero is in battle, protect this card from Heroes. | GoC `207-Herod-Agrippa-I` (Tim's pick) |
| *Gray blocker, big* (name at build) | 6/12 | none | a catalog printing, at build |
| *Gray blocker, small* (name at build) | 5/5 | none | a catalog printing, at build |

- The two Herods' texts are Tim's. Archelaus's matches Pharaoh's wording in this set, and both are the real GoC cards' protections, cut short.
- The numbers are the real GoC cards'. They make Agrippa the tempting one (more strength) and Archelaus the right one.
- The skill's brigade table gains a row: **Gray = the Gospel-era rulers and their men (the Herods, Romans).**
- The skill bans scans that carry the © 2024/2026 "Cactus Game Design" watermark. GoC is a recent set, so the builder checks the two Herod scans. If they are watermarked, Tim is asked before any other art is used.

**To pull** (`cardNames.ts` + `cards.ts`, `make pull-beginnings`): the four above, plus Ishbibenob's Sword, Loyalty of Jonathan, Bravery of David.

| Card | Side | Type | Numbers | Text |
|---|---|---|---|---|
| Joab | Learner | Hero, purple, Warrior | 6/6 | none |
| Sibbechai | Learner | Hero, purple, Warrior | 6/6 | Protected from giants. |
| Abishai | Learner | Hero, purple, Warrior | 8/8 | none |
| Loyalty of Jonathan | Learner | GE, purple | 2/2 | Hero may band to a purple hero. |
| Royal Parade | Learner | GE, purple | 3/3 | none |
| Shields of Gold | Learner | GE, purple, Weapon | 2/2 | none |
| Bravery of David | Learner | GE, purple | 7/0 | Protect your Heroes from harm until end of turn. |
| Five Smooth Stones | Learner | GE, purple | 2/0 | Discard an evil card in battle. Regardless of protect abilities. |
| Son of God | Learner | Dominant | | Negate and rescue a Lost Soul. (the printing lessons 5 on use, Forge id `f2dc4e5c`) |
| Pharaoh, Hard Hearted | Opponent | EC, pale green, Warrior | 6/6 | Protected from lone heroes. |
| Egyptian Charioteers | Opponent | EC, pale green, Warrior | 6/8 | While an Evil Weapon is in battle, protect this character from harm. |
| Make Bricks | Opponent | EE, pale green | 2/4 | Underdeck a hero. Cannot be prevented. |
| Philistine Charioteers | Opponent | EC, black, Warrior | 6/8 | While an evil weapon is in battle, protect this character from harm. |
| Ishbibenob's Sword | Opponent | EE, black, Weapon | 3/2 | none |
| Caleb | Opponent | Hero, White, Warrior | 8/8 | none |
| Moses | Opponent | Hero, White | 10/10 | none |
| Hands Held Up | Opponent | GE, White | 3/3 | none |
| Christian Martyr | Neither hand | Dominant (evil) | | Discard a Hero. (previewed, never played) |

**Cast.**
- The learner plays David's mighty men (purple) on offence, which is where Bravery of David, Five Smooth Stones and Loyalty of Jonathan are. They block with **gray** Herods and their men (Tim).
- The opponent keeps the White Exodus Heroes Tim chose for lessons 4 and 5. They block with pale green Egyptians (Pharaoh, the Egyptian Charioteers, Make Bricks) and black Philistines (the Philistine Charioteers and Ishbibenob's Sword).
  - Two evil colours in one deck is normal in real play.
  - The black pair is there because every pale green weapon has an ability that would fire in turn 5's battle, and Ishbibenob's Sword has none.
- No red and no evil gold (Tim's rule): the Herods are evil gold in print and gray here.

## Shape

- A whole game. The learner goes first and skips the draw. The learner wins at four Lost Souls, the last taken by Son of God.
- **Five turns**, about 15 minutes (lesson 5 is 12). A trap adds about a minute when it springs.
- The opponent ends with 0, 1 or 2 souls, depending on the learner's blocks on turns 2 and 4. No line states the score.

## The game

### Turn 1 (you): Pharaoh, and a band against protection

1. **Your turn, your phases.**
   - BaboonyTim points at the phase bar once: "This time you move it." The learner presses on to Upkeep. One line: "Nothing happens in Upkeep today."
   - **Preparation is a choice:** put Heroes in your territory, or keep them in hand. One line gives the tradeoff: "Heroes can attack from your hand or territory. In territory, your opponent can see them."
   - Evil Characters stay in hand on the learner's turns, with lesson 5's reason: "Keep him in your hand, where they can't see him coming." Otherwise Caleb or Moses would attack straight into a blocker they can see.
   - Then the learner moves to Battle.
   - **From turn 3 on**, nothing points at the bar. One line at the turn's start says what to do this turn, and the lesson waits.
2. **Choice: attack.** The line gives the goal, "Rescue a soul." Either Joab or Sibbechai (both 6/6) attacks, from hand or territory.
   - Refused with reasons:
     - an Evil Character: "Heroes attack. Evil Characters block."
     - Son of God: "Keep Son of God for your winning soul."
3. **They block with Pharaoh, Hard Hearted** from hand. The opponent has not had a turn, so their territory is empty.
   - One line reads him, pointed at the battle totals: "Pharaoh is protected from lone heroes. The numbers say 6, but against him a lone Hero's strength counts as zero."
   - Pharaoh's strength 6 beats your toughness 6, so you are being defeated and you have initiative.
   - The step banner overrides the table's line, which does not know about protection.
   - If Sibbechai is in the battle or previewed: "Sibbechai's protected from giants, but Pharaoh isn't a giant." This comes after Pharaoh's protection is explained.
4. **Catch: choose an enhancement.** In hand: Loyalty of Jonathan and Royal Parade.
   - **Royal Parade.** It lands on your Hero. The chip shows 9/9, but its strength 3 also counts as zero, because a lone Hero used it.
     - BaboonyTim, with Loyalty of Jonathan in the preview: "Your Hero is alone, so Royal Parade's strength 3 counts as zero too. The band wins without it: keep it for later."
     - **Only Royal Parade goes back to your hand.** The battle and the block stay as they were. It is needed on turn 3, and the line says so honestly.
     - No line says the rescue failed or that the card can't win. Royal Parade then the band would win, and the line does not deny it.
   - **Loyalty of Jonathan (right).** "Hero may band to a purple hero."
5. **Guided: the band.** The other 6/6 joins from hand or territory.
   - Now neither Hero is alone, so all their strength counts: Joab 6 + Sibbechai 6 + Loyalty 2 = 14 against Pharaoh's toughness 6.
   - Pharaoh's 6 cannot beat your toughness 14.
   - They hold no evil enhancement and pass. Win Battle; they give up a soul.
6. The table moves to the Discard Phase ("The battle is over, so the table moved on to Discard."). The learner presses End Turn. The hand is at eight or fewer on every route.

### Turn 2 (them): pick the bigger blocker

1. They draw and put Heroes in their territory. Caleb (8/8) attacks from hand.
   - In your hand: the **big gray blocker** (6/12) and the **small** one (5/5).
2. **Route: block, or not.**
   - **Big blocker (right).**
     - Caleb's 8 cannot beat its toughness 12, and its 6 cannot beat Caleb's 8: a stalemate.
     - It played last, so they have initiative. Hands Held Up would make Caleb 11, still short of 12, so they pass.
     - The line doesn't peek at their hand: "Caleb's 8 can't beat toughness 12. They pass."
     - The battle ends; nobody is rescued.
   - **Small blocker.**
     - Caleb's 8 beats its toughness 5, and its 5 cannot beat Caleb's 8. You are losing and have initiative, with nothing to play: Battle Lost.
     - Your blocker is discarded, and you choose a soul to give up.
     - BaboonyTim: "Your big blocker's toughness 12 would have held Caleb's 8."
   - **No block** (Battle Lost): you give up a soul.
     - BaboonyTim: "Your big blocker's toughness 12 would have held Caleb's 8."
3. They end their turn (stop for Next).

**On both of their turns:**
- Son of God is refused with "Keep Son of God for your winning soul." Lesson 4 and PR B taught that a Dominant can be played on either turn (finding A8).
- Royal Parade on a gray blocker is refused: "An Evil Character can't use a good enhancement."
- A second blocker is refused: "A second blocker needs a band ability to join."

### Turn 3 (you): protect your Hero before they can harm him

1. You draw three: Bravery of David, Herod Archelaus and Herod Agrippa. You move through your phases.
   - One line at the turn's start: "Two Herods, for blocking on their turn. Now rescue another soul."
   - Bravery of David in Preparation is refused: "Enhancements are played in battle."
   - Only Joab and Sibbechai can attack, both 6/6, so the numbers below hold for either.
2. **Choice: attack** with Joab or Sibbechai.
3. **They block with Egyptian Charioteers (6/8)** from hand. Three bubbles come before the choice, and the harm definition is the one the choice depends on (common-sense pass 2, A4):
   - The block bubble: "Egyptian Charioteers block. No evil weapon is in battle, so their protection is off."
   - "Their 6 beats your toughness 6. Your 6 can't beat their toughness 8."
   - "Abilities on evil cards harm your Heroes. Abilities on good cards don't."
4. **Strategy line before the choice:** "Some evil cards can take a Hero out of battle. Think about what they could do next."
5. **Trap: choose an enhancement.** In hand: Bravery of David, Royal Parade.
   - **Royal Parade first (the trap).**
     - 9/9 against 6/8: your 9 beats their 8, and their 6 cannot beat your 9. You are winning, so they have initiative.
     - They play **Make Bricks** (2/4): "Underdeck a hero."
     - **Special Initiative, before the underdeck** (finding B2; Tim's rule from lesson 3). This is a `say` step with Next.
       - "Your last Hero is being removed: Special Initiative. Only an enhancement that interrupts or negates can be played."
       - Refusals:
         - Bravery here: "Bravery of David protects, and Special Initiative only lets you interrupt or negate."
         - Son of God here, with lesson 4's line: "Dominants cannot be played in Special Initiative."
     - Your Hero goes to the bottom of your deck. No Hero is left in battle, so the rescue fails.
     - The script **keeps the battle open** for the rewind.
     - One line: "That was harm, an evil card's ability targeting your Hero. Bravery of David first would have protected him."
     - **Rewind** to the enhancement choice (step 5). Back come:
       - your Hero, from the bottom of your deck into battle;
       - Make Bricks, to their hand;
       - Royal Parade, to your hand.
     - Then: "Your Hero is back. Choose again."
   - **Bravery of David first (right).**
     - 13/6 against 6/8: both sides are being defeated (13 ≥ 8, 6 ≥ 6), which is mutual destruction.
     - They did not play last, so they have initiative. Make Bricks cannot target your protected Hero, and its numbers (8/12 against 13/6) would leave it mutual, so they pass.
     - One line, with Christian Martyr in the preview: "Bravery would stop even Christian Martyr: it's an evil Dominant."
6. **Guided: Royal Parade.** Royal Parade is the winning card here, so it is not "the wrong card" twice (finding A13). Line: "Their 6 still beats his toughness 6, so both would fall. Royal Parade makes his toughness 9."
   - 16/9 against 6/8: your 16 beats their 8, and their 6 cannot beat your 9.
   - They have initiative. Make Bricks would make them 8/12: your 16 still beats 12, and their 8 still cannot beat 9. They pass.
   - Win Battle; they give up a soul.
   - After the battle, the one place Make Bricks is named on this route, and the one place "Cannot be prevented" is explained. Every learner reaches it.
     - "They held Make Bricks. Bravery of David kept it off your Hero."
     - "Cannot be prevented gets past a prevent, not past protection."
7. The table moves to Discard. End Turn.

### Turn 4 (them): Moses alone, and two Herods

1. They draw. In Preparation they put **Philistine Charioteers** in their territory and equip **Ishbibenob's Sword** to them.
   - Line: "A warrior can keep a weapon. It goes into every battle with him." This sets up turn 5.
2. **Moses (10/10) attacks alone.**
   - A guiding line names the better block without moving anything: "Moses is alone. Which of your Herods is protected from lone heroes?" It previews Herod Archelaus.
3. **Route: block, or not.** Your possible blockers:
   - Herod Archelaus and Herod Agrippa, in hand (Evil Characters stay in hand on your turns);
   - the big gray blocker (in territory if it blocked on turn 2, otherwise in hand);
   - the small one, if it survived turn 2.

   | Block | What happens | BaboonyTim |
   |---|---|---|
   | **Herod Archelaus (right)** | Moses is alone, so his 10 counts as zero, and Archelaus' 9 cannot beat Moses' 10: a stalemate. They have initiative; Hands Held Up would be used by a lone Hero and also count zero, so they pass. Nobody is rescued. | "Moses came alone, so his 10 counts as zero against Archelaus' toughness 10." / "Anything a lone Moses uses counts as zero too." |
   | **Herod Agrippa** ("yolo") | One Hero, so Agrippa's protection is off. Moses' 10 beats his toughness 9 and his 11 beats Moses' 10: mutual destruction. They did not play last, so they have initiative and play Hands Held Up: Moses 13/13 survives Agrippa's 11 and beats his 9. Battle Lost: Agrippa is discarded and you give up a soul. | "Agrippa is protected only while more than one Hero is in battle." / "Moses came alone. Archelaus would have held." |
   | Big gray blocker | Moses' 10 cannot beat 12: a stalemate. They play Hands Held Up: 13 beats 12, and its 6 cannot beat 13. Battle Lost: discarded, soul given up. | "With Hands Held Up, Moses' 13 beats toughness 12." / "Against Archelaus, a lone Moses counts as zero, and so does anything he uses." |
   | Small gray blocker | Moses' 10 beats 5. Battle Lost: discarded, soul given up. | "Archelaus would have held: Moses came alone." |
   | No block | Battle Lost: soul given up. | "Archelaus would have held: Moses came alone." |

4. They end their turn (stop for Next).

### Turn 5 (you): two ways past protection, then Son of God

1. You draw three: Abishai (8/8), Five Smooth Stones and Shields of Gold. You move through your phases.
   - One line at the turn's start, pointing at their Charioteers and the Sword: "Their Charioteers carry an evil weapon, so in battle they are protected from harm."
   - **Refused in Preparation, with honest reasons** (findings B5 of both reviewers):
     - Equipping Shields of Gold: "Keep Shields of Gold in hand this time: this battle is about getting past their protection."
       - In a real game, equipping it could be good play: a 10/10 Abishai might not get blocked at all. The refusal is a guardrail, like lesson 5's Hannah line, and does not pretend otherwise.
     - Five Smooth Stones: "Enhancements are played in battle."
2. **Choice: attack** with Joab, Sibbechai or Abishai.
3. **The Philistine Charioteers block.** With the Sword they are 9/10.
   - Against a 6/6: their 9 beats your 6, and your 6 cannot beat 10.
   - Against Abishai 8/8: their 9 beats your 8, and your 8 cannot beat 10.
   - Either way you are losing and have initiative.
   - Now, in battle: "Find a way past their protection."
4. **Route (goal step): "Win this battle."** In hand: Five Smooth Stones, Shields of Gold.
   - The learner may play one or both. The step ends when you are winning (the existing battle maths, plain numbers) or no Evil Character is left in battle.
   - **Five Smooth Stones' target** is chosen as in lesson 2's Dagger: the learner puts the card in their discard pile. Its only allowed target is the Charioteers; their Sword goes with them.
     - If the learner tries the Sword: "Discard the Charioteers, and their Sword goes with them." Equipped cards follow the card they are on (REG p. 12). The line does not call the Sword wrong (finding A5).
     - Discarding the Sword is legal in a real game. Leaving it out keeps the routes to two and avoids dragging an attached weapon on a phone.

   | Route | Abishai 8/8 | Joab or Sibbechai 6/6 |
   |---|---|---|
   | Stones first | Charioteers discarded regardless of protection; nothing blocks; you win | Same |
   | Shields first | 10/10 against 9/10: your 10 beats 10, their 9 cannot beat 10; you win | 8/8 against 9/10: still losing. A nudge route: "Still short: 8 against their toughness 10. What else do you hold?" Then Stones wins as above |

   - **Every route hears both ways past protection.** The route says its own way first, then names the other, true for that route (finding N3):
     - Stones played, attacker Abishai: "Five Smooth Stones works regardless of protect abilities." / "Numbers would work too: protection from harm stops abilities, not strength."
     - Stones played, attacker 6/6, with or without Shields first: "Five Smooth Stones works regardless of protect abilities." / "Protection from harm doesn't stop strength. With Abishai, Shields of Gold alone would have won."
     - Shields alone (Abishai): "Protection from harm stops abilities, not numbers." / "Five Smooth Stones would work too: it says regardless of protect abilities."
   - These lines do not name the numbers, which differ by route. They point at the totals chip instead (my call, below).
   - **Stones routes, Special Initiative** (finding B2): their last character is being removed, so they get Special Initiative. "They get Special Initiative, but play nothing."
   - **Shields-alone route (Abishai): they pass**, with the line on Make Bricks, still in their hand since turn 3 (finding B1): "They still hold Make Bricks, but it does not match the brigade of their black Charioteers."
     - Only this route says it, because only here are the Charioteers still in battle when they pass (finding A6).
5. Win Battle; they give up a soul.
6. **Guided: Son of God** ("Negate and rescue a Lost Soul.") takes one of their souls, in the Battle or Discard Phase. That is your fourth.
7. Outro. The hook for lesson 7 ("Fortresses, Artifacts and the Reserve"), then "Good game!"

### The decks (top first)

The builder settles the exact cards under these constraints. The whole-script test checks each one, on every route.

Learner (`LEARNER_DECK`):
- **Deal.** At least two Lost Souls in their Land of Bondage, so turns 2 and 4 can each cost one. Hand: Joab, Sibbechai, Loyalty of Jonathan, Royal Parade, the big and small gray blockers, Son of God, and one filler with no use this game.
- **Turn 3 draw:** Bravery of David, Herod Archelaus, Herod Agrippa.
- **Turn 5 draw:** Abishai, Five Smooth Stones, Shields of Gold.
- **Never drawn:** fillers.
- **Underdeck.** Turn 3's trap puts the Hero under the deck, and the rewind takes it back out. A trap never changes the script's idea of the deck.

Opponent (`OPPONENT_DECK`):
- **Turn 1:** Pharaoh, Hard Hearted is their only Evil Character in hand. They hold no evil enhancement.
- **Turn 2:** Caleb is their biggest Hero in hand or territory (finding B6). Moses, with Hands Held Up, would beat the big gray blocker's 12, so Moses arrives in their turn 4 draw.
- **Turns 2 and 4:** Hands Held Up is in hand.
- **Turn 3:** Egyptian Charioteers is their only Evil Character that can block. Make Bricks is their only evil enhancement.
- **Make Bricks is Territory class** in the pulled card data. A Territory class Enhancement can be played outside battle on a character in territory (p. 125).
  - On turn 2 they hold both the Egyptian Charioteers and Make Bricks. They could put the Charioteers in territory and underdeck one of your Heroes there.
  - They hold it for battle instead. Played in battle, it stops a rescue outright, which is worth more than removing one of two 6/6 attackers (finding A3). The script makes that choice and says nothing about it.
  - No pale green character is in their hand or territory on turn 4, so the same question does not come up again.
- **Turn 4:** Philistine Charioteers and Ishbibenob's Sword are in hand for Preparation. Moses attacks.
  - They hold no band ability (finding A4). A band would switch Archelaus's protection off and Agrippa's on, and "Moses is alone" depends on it.
- **Turn 5:** they hold no evil enhancement that matches the brigade of a character they have in battle. Make Bricks stays in hand, pale green and unusable.
- **Turn 5:** the Philistine Charioteers are their only Evil Character in play or in hand.
- **Christian Martyr** lies in their never-drawn cards, so the turn 3 line can preview it.
- **Their Land of Bondage** holds a soul at the start of turns 1 and 3, and **two** at the start of turn 5: one for the battle, one for Son of God.
- **Hands:** eight or fewer at each turn's end on every route, both seats. They put White Heroes in their territory to stay at eight.

## What the software needs

Server: nothing new expected. Check that equipping a weapon to a warrior in a territory works on the lesson table (item 6).

1. **The learner runs their own phases.** `Lesson.learnerRunsPhases?: true` turns this on. Lessons 1 to 5 do not set it, so they are unchanged.
   - On the learner's turns, the runner no longer sets a step's `phase` (`setPhaseMove` in `lessonRunner.ts`). Instead, `do` steps expect `{ type: 'phase' }` with the `phase-bar` control allowed.
   - The gate refuses a phase behind the current one (`lessonGate.ts`, `setPhase`), with its own line: "A turn only moves forward."
   - It also refuses a phase **past the one the current step needs** (finding B7). Otherwise a learner could jump from Preparation to Discard before attacking and lock the lesson.
     - The likeliest slip is tapping Battle straight from Draw, so its line names the actual next phase: "One phase at a time. Next is Upkeep."
     - Jumping past Battle: "Attack first: the Battle Phase comes before Discard."
   - **One phase at a time** on the learner's turns: the gate allows only the next phase (finding A9). Preparation has something in it on every learner turn (characters to place, the Herods, turn 5's pointer and refusals), so no skip is offered. The phase order gets practised every turn.
   - End Turn is refused until the turn's last step, with a line saying what is left ("There's a soul to rescue first.").
   - Moving to Discard with a battle open is refused: "Finish the battle first."
   - A move made in the wrong phase is refused by the step's `notThatOne` lines ("Attacks happen in the Battle Phase.").
   - The learner presses End Turn (the `end-turn` control). Battle to Discard is the server's own move after a battle (`end_battle`, `surrender_soul`), so no step asks for it.
   - The opponent's turns are unchanged: the script sets their phases.
2. **Expectations.**
   - `{ type: 'allOf'; of: Expectation[] }`.
   - `{ type: 'battleWinning'; seat }` from the existing battle maths (`battleMath.ts`): the seat's side is winning, or the other side has no character in battle.
   - Moves already list several cards and several origins (hand or territory), and a step already stays open across allowed moves until `expect` matches.
3. **Routes** (one mechanism for routes and traps).
   - `DoStep.routes?: Array<{ id: string; when: Expectation; steps: Step[]; rewindTo?: string }>`.
   - When the step's table matches a route's `when`, the runner plays that route's own steps (opponent actions, say lines, follow-up `do` steps such as Battle Lost or a soul choice). Routes are tried in order.
   - **Without `rewindTo`**, the lesson then carries on with the main script after the step. The table may now differ by route: a blocker is gone, a soul has been given up.
     - Main-script steps after a route must hold on every route. The whole-script test checks that.
     - A card that may be gone stays listed in later allowed moves and simply never moves.
   - **With `rewindTo`** (a trap or catch), the runner then rewinds to a step **inside the same open battle** (the enhancement choice):
     - returns every card that is not in a deck to where it lay when step `rewindTo` began, and takes back out any card the trap put into a deck;
       - turn 3's Hero comes back from the bottom of the learner's deck into the battle;
     - clears notes the trap wrote;
     - carries on from `rewindTo`.
   - The trap's own steps **must not close the battle**. Check that the server leaves a battle open when one side has no character left (turn 3, after the underdeck). If it closes it, the fallback is to rewind to the attack step (revision 2's behaviour). Then the block and its say steps are skipped on the second pass, so the learner does not hear them twice. The builder reports which one holds.
   - The baseline for `rewindTo` is captured as each step's is now (`captureBaseline`) and kept in the progress record (`lessonResume.ts`), so a reload mid-route still knows where it is and where to rewind to.
   - A trap may not draw. A lesson test checks the script's deck state (`scriptAt`) is the same before the trap and after the rewind.
   - The progress record notes which route is running. Routes nest no deeper than one level.
4. **Banner overrides** where protection changes who is winning (turns 1 and 4). These already exist (`StepBase.banner`).
5. **The whole-script test** plays every route of every choice at least once.
   - Routes rejoin, so the full product of all choices is not needed. But every route of turn 2 is followed through turn 4's routes that its outcome allows (blocker alive or gone).
   - `learnerActs` (`runner/__tests__/playLesson.ts`) takes a route plan.
   - The battle check (`battleChecks.ts`) must know that a lone Hero's strength counts as zero against Pharaoh and Herod Archelaus, or those steps are annotated so it accepts them. The builder chooses.
6. **The opponent equips in Preparation.** Turn 4 uses `playToTerritory` for the Charioteers, then `equip` for the Sword from hand to the Charioteers in territory.
   - `equip`'s doc comment describes the after-battle rule. Extend it.
   - Check in a browser that the table attaches a weapon from hand to a warrior in a territory, and that the Sword goes into battle with the Charioteers when they block.
7. **A preview of a card not on the table.** Christian Martyr lies in the opponent's never-drawn cards, so `LessonLayer.tsx`'s deck lookup finds it. Check that this holds.
8. **The dev fast-forward** (`actAsLearner` in `useLessonRunner.ts`) follows the main route.
9. **Cards.**
   - Four gray cards made and seeded with the `beginnings-card` skill. Its brigade table gains the Gray row, and the Herods' abilities go in `rawText`.
   - `cardNames.ts`, `cards.ts`, `make pull-beginnings`.
10. **Script and tests.**
    - `app/learn/lessons/protect/lesson.ts`, `__tests__/lesson.test.ts`, `__tests__/wholeScript.test.ts`.
    - The `COURSE` entry in `registry.ts` gets the script (minutes 15).
11. **Docs.**
    - This file.
    - The roadmap: lessons 5 and 6 built, lesson 6's card list as here, the items moved elsewhere listed below.

**Order of work.** The lessons 4 and 5 review (branch `feat/learn-lessons-4-5-review`, "PR B") has no pull request yet; its server half, #789, merged 2026-12-01.
- I rebase it on `origin/main` and open it. Merging it is Tim's call.
- Lesson 6 uses the negate Son of God, Action Priority and the `optional` step from it, so lesson 6's branch is stacked on PR B's. Its pull request targets `main` once PR B has merged.

## Decisions and my calls (Tim can reverse)

- **The opponent's turns are routes, not traps.** A weaker block loses the battle and the game carries on (my reading of "let the opponent win the battle"). Only the protect traps on the learner's turns rewind.
- **Herod Archelaus is the lone-heroes one and Agrippa the more-than-one-Hero one**, as Tim listed them and as the real GoC cards have it. Their numbers are the GoC cards' (9/10 and 11/9).
- **The two other gray blockers** (6/12 and 5/5, no ability) get names and art at build. The builder picks Gospel-era names and reports them.
- **The harm nuance is taught in words, not in a play.**
  - The only good Beginnings card whose ability targets a Hero is Barak, lesson 8's card, so lesson 8 shows "good cards aren't harm" on the table.
  - Christian Martyr appears only in the preview, as the evil example. An opponent holding it would rationally use it to stop a rescue (on turn 3 it would bounce off Bravery, but on turns 1 and 5 it would not), so the opponent never holds it.
- **Left out, to keep the count at ten:**
  - Goliath's Armor and Captain Potiphar's "protect from the next good card". Ordering your enhancements is a good Advanced drill.
  - Potiphar's capture: lesson 5 taught capture.
  - Wisdom: gold, and Bravery of David teaches the same thing in purple.
  - Wall of Protection: a Fortress, lesson 7.
  - **Negating a protection** (Hinds' Feet). The roadmap names it as a way around, but it would be a third route through turn 5. It is noted for lesson 7 or a drill.
  - Five Smooth Stones on the Sword (above).
- **Pharaoh blocks from hand on turn 1.** The opponent's territory is empty on turn 1.
- **The traps rewind to the enhancement choice.** The battle stays open, and only the cards the trap moved go back. The two possible attackers are identical 6/6s, so rewinding to the attack would only replay the block and its lines.
- **The reveal line on turn 3** ("They held Make Bricks ...") shows the opponent's hidden card once, so a learner who chose right first still sees what the protection did. It also explains Make Bricks being in their hand on turn 5.
- **Lines after a route whose numbers differ** point at the totals chip instead of naming numbers (turn 5 only). This is an exception to "name both numbers in every comparison". Every other comparison still names its numbers.
- **Five Smooth Stones carries the Warrior class** in the Forge, where Weapon may be meant (already on the roadmap's list to check). Nothing here depends on it.

## Lines that carry the rules

Drafts; the builder may tighten them under the house rules.

**Turn 1**
- "This time you move the phase bar." / "Nothing happens in Upkeep today."
- "Heroes can attack from your hand or territory. In territory, your opponent can see them."
- "Rescue a soul. Choose your Hero."
- "Pharaoh is protected from lone heroes. The numbers say 6, but against him a lone Hero's strength counts as zero."
- "Sibbechai's protected from giants, but Pharaoh isn't a giant."
- "Your Hero is alone, so Royal Parade's strength 3 counts as zero too. The band wins without it: keep it for later."
- "Two Heroes, so neither is alone. Now all your strength counts: 14 against his toughness 6."
- "The battle is over, so the table moved on to Discard."

**Turn 2**
- "Caleb's 8 can't beat toughness 12. They pass." / "Your big blocker's toughness 12 would have held Caleb's 8."

**Turn 3**
- "Two Herods, for blocking on their turn. Now rescue another soul."
- "Egyptian Charioteers block. No evil weapon is in battle, so their protection is off."
- "Their 6 beats your toughness 6. Your 6 can't beat their toughness 8."
- "Abilities on evil cards harm your Heroes. Abilities on good cards don't."
- "Some evil cards can take a Hero out of battle. Think about what they could do next."
- "Your last Hero is being removed: Special Initiative. Only an enhancement that interrupts or negates can be played."
- "That was harm, an evil card's ability targeting your Hero. Bravery of David first would have protected him." / "Your Hero is back. Choose again."
- "Bravery would stop even Christian Martyr: it's an evil Dominant."
- "Their 6 still beats his toughness 6, so both would fall. Royal Parade makes his toughness 9."
- "They held Make Bricks. Bravery of David kept it off your Hero." / "Cannot be prevented gets past a prevent, not past protection."

**Turn 4**
- "A warrior can keep a weapon. It goes into every battle with him."
- "Moses is alone. Which of your Herods is protected from lone heroes?"
- "Moses came alone, so his 10 counts as zero against Archelaus' toughness 10." / "Anything a lone Moses uses counts as zero too."
- "Agrippa is protected only while more than one Hero is in battle." / "Moses came alone. Archelaus would have held."

**Turn 5**
- "Their Charioteers carry an evil weapon, so in battle they are protected from harm." / "Find a way past their protection."
- "Keep Shields of Gold in hand this time: this battle is about getting past their protection."
- "Discard the Charioteers, and their Sword goes with them."
- "Still short: 8 against their toughness 10. What else do you hold?"
- "Five Smooth Stones works regardless of protect abilities." / "Protection from harm stops abilities, not numbers." (each route's pair as in turn 5)
- "They get Special Initiative, but play nothing."
- "They still hold Make Bricks, but it does not match the brigade of their black Charioteers."

**Refusals**
- Phases:
  - "A turn only moves forward."
  - "One phase at a time. Next is Upkeep." (names the actual next phase)
  - "Attack first: the Battle Phase comes before Discard."
  - "Attacks happen in the Battle Phase."
  - "Finish the battle first."
  - "There's a soul to rescue first."
- Characters and cards:
  - "Heroes attack. Evil Characters block."
  - "Keep him in your hand, where they can't see him coming."
  - "A second Hero needs a band ability to join. Read your cards."
  - "An Evil Character can't use a good enhancement."
  - "A second blocker needs a band ability to join."
  - "Enhancements are played in battle."
- Son of God:
  - "Keep Son of God for your winning soul."
  - "Dominants cannot be played in Special Initiative."
- Special Initiative (turn 3 trap): "Bravery of David protects, and Special Initiative only lets you interrupt or negate."
- End screen `learned`: "Protect", "Banding past it", "Harm", "Regardless", "Your own turn".

## House rules (from lessons 1 to 5; the lesson tests enforce most)

- **Lines.** One or two short sentences, 125 characters at most (Tim's own lines up to 140, listed in the test's `OWNERS_LINES`). Aim shorter.
- **Name the outcome, never the gesture.** "Put him into battle", not "Drag".
- **Previews.** A card named in a line is shown in the preview. A must-read line comes before the line that rings the card the next `do` step moves.
- **Numbers.** Name both numbers in every comparison (exception above). Write "beat", not "reach". No coined phrases. Brigade lines say "matches the brigade of".
- **Icons.** Enhancements carry their icon where first named (good book, evil skull), Dominants their lamb or reaper.
- **Territory.** Heroes in a row along the top of a territory, Evil Characters in a row below.
- **Every block that cannot win, and every non-block, has a reason in a line.** No pointless opponent move: the opponent plays a card only when it changes the battle.
- **No line says an ability is used up.**
- **Banned phrases:** "so say so", "it will keep", "go with the battle".
- **End screen `learned`:** three to five items.

## Not in this lesson

Goliath's Armor, Captain Potiphar, Wisdom, Wall of Protection, negating a protection, Five Smooth Stones on a weapon, immunity beyond one line, Fortresses, Artifacts, the Reserve, separate scripts to the end (the full option 3).

## Checking it

- **Tests:** `vitest` over `app/learn`, `app/play/lesson`, `app/shared`, `lib/cards`; `tsc`. The whole-script test plays every route on the in-memory table.
- **Browser walk** at 1440x900 with a mouse and at 844x390 with touch:
  - the first phase press, and a backward phase refused;
  - turn 1's catch (Royal Parade back to hand), then the band;
  - turn 2's three routes;
  - turn 3's trap, with the Hero coming back from the deck bottom, then the right route and the Christian Martyr line;
  - turn 4: Archelaus, Agrippa, and one of the others;
  - turn 5 by each route.
- **Reloads:** mid-trap (after Make Bricks, before the rewind), mid-route on turn 4, and mid-turn 5.
- **Phone:** on turns 4 and 5 the Sword sits on the Charioteers, in their territory and then in battle.
  - The table draws an attached weapon under its warrior, so only its edge shows. On a phone the Sword is read by press and hold, as every attached weapon is on the table; a tap on a card the step doesn't name reads nothing in a lesson.
  - Each line that names the Sword shows it in the preview (turn 4's equip line and "A warrior can keep a weapon…", turn 5's block, and the Stones route's "Ishbibenob's Sword goes with them"). The preview pane sits beside the table with a mouse; a phone has none, so there the press and hold is the way to read it.
  - The battle band must not hide the Sword when they block.
