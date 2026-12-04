# Learn lesson 6, turn 5: a negate war on every route

Tim, 2026-12-03, approved: "have the black enhancement negate and discard the good enhancement so both battles would need the negate. I approve it." Lands in PR #802.

## Why
- Tim: "for the last battle where we try to discard their guy, let's have a negate war where the opponent will try to negate in special initiative. Then let us have a GE that is able to negate their negate."
- Turn 5 has two ways past the protected Charioteers: Five Smooth Stones (discard, regardless of protect) or Shields of Gold on Abishai (numbers). A negate only in Special Initiative would happen on the Stones way alone. Tim's rule puts it on both: the black enhancement negates and discards whichever good enhancement turned the battle.
- Tim also: "The lesson about harm not including battle by the numbers doesn't quite land." He did not say what fell flat; my change for it is marked as my call below.

## Rules (REG 11.1)
- **Special Initiative** (p. 121-122): when an opponent's ability would leave a player with no character in battle, that player may play an enhancement that interrupts or negates it. "If the interrupt or negate effect on the Enhancement played during Special Initiative is negated or otherwise undone ... that does trigger a separate instance of Special Initiative."
- **Negate** (p. 57): it undoes active or completed abilities and keeps them from completing. Negating an ability that moved cards returns the cards still in their second place to the first. So negating their negate-and-discard brings the good enhancement back from the discard pile to battle, and Five Smooth Stones' discard reactivates.
- **Harm** (p. 109): targeting an ability on a card is not harm. Protection from harm does not stop a negate aimed at their enhancement, and it does not stop numbers.

## New cards (Beginnings, seeded as Forge drafts by the `beginnings-card` skill)
| Card | Brigade, type | Numbers | Ability |
|---|---|---|---|
| (name: skill's pick) | Black EE | 0 / 0 | Negate and discard a Good Enhancement. |
| (name: skill's pick) | Purple GE | 0 / 0 | Negate an Evil Enhancement. |

- Black, to match the Charioteers. Purple, to match Joab, Sibbechai and Abishai (the set's negating good enhancements, Jawbone of a Donkey and The Sword of Gideon, are gold).
- My call: 0 / 0 each (rules re-review, finding 1). The purple card is in hand at the choice: at 2 / 2 it would win the battle by numbers alone (Abishai 10 / 10, or a 6 / 6 with Shields 10 / 10, against 9 / 10), their card would negate it instead, and the war would never happen. At 0 / 0 it can't, and with no evil enhancement in battle yet it truthfully has nothing to negate. Their card at 0 / 0 keeps the war's numbers the ones the learner already knows (9 / 10). The tests pin both cards' numbers and texts, so a Forge edit to either breaks them loudly. Names, art and any rewording are Tim's in the Forge, as always.

## The deal (rules review, finding 1)
A draw is three cards (p. 102), and turn 5's three (Abishai, Five Smooth Stones, Shields of Gold) are all needed. The purple card can't be in hand on turn 3 either: it would answer Make Bricks in Special Initiative and defuse the trap. So (my call):
- **Shields of Gold moves to the opening hand, in Esau's Anger's place.** The purple card takes Shields' place in the turn 5 draw.
  - Shields on turn 1 or 3 would make a second Royal Parade (on turn 3 it springs the same trap), and it is a weapon, so it could be equipped in Preparation too (p. 128). Every learner step of turns 1 and 3 that takes a card answers it with "Save Shields of Gold for a later battle." (true wherever it would also work, as at `t3-parade`). That and the line below are the only changes before turn 5.
  - Esau's Anger goes, and with it the brown line on turns 2 and 4 ("Esau's Anger is brown, so it doesn't match the brigade of your gray blockers."). Shields tried on a gray blocker gets its own copy of the existing answer: "An Evil Character can't use a good enhancement."
- **The purple card on turn 5 before the war:** `t5-start` rings it among the three cards drawn (in Shields' place). `t5-to-battle` answers it with `IN_BATTLE`, `t5-attack` with `ATTACK_FIRST`, and `t5-goal` and `t5-short` with a true line: it negates an evil enhancement, and they haven't played one.
- **Their black card takes Seventy Elders' place in their turn 2 draw** (the one draw with a spare card). It sits in their hand from then on, and no line says otherwise: black can't go on the pale green Egyptian Charioteers. The hand rules in the script's header comment and their tests are reworded to "the only evil enhancement that matches".

## Turn 5, new shape
1. **Unchanged:** start, phases, attack, their block (Charioteers + Ishbibenob's Sword, 9 / 10), the numbers line.
2. **Harm, before the choice (my call).** A new line before the goal, at the totals: protection from harm stops abilities, not numbers (p. 109; p. 52, a protected card "may be targeted by the strength"). The goal line stops saying "find a way past their protection" (which implies numbers need to get past it). The after-battle lines keep one short "the other way works too". The rules reviewer's caution, kept on purpose: said before the choice, it hands over half the puzzle. Tim found it didn't land said afterwards, about a way the learner may not have taken.
3. **The choice, unchanged:** Five Smooth Stones or Shields of Gold. Shields on a 6 / 6 is still short (8 / 8 against 9 / 10) and nudged to Stones.
4. **They negate and discard it.**
   - **Stones:** Five Smooth Stones is removing their last character: Special Initiative. They play the black enhancement: Stones is negated and discarded.
   - **Shields on Abishai (10 / 10 against 9 / 10, winning):** the initiative is theirs. They play it on Shields of Gold, negated and discarded. Abishai is 8 / 8 against 11 / 12.
5. **Guided: negate their enhancement.** The learner plays the purple enhancement. It is the only card the step takes:
   - Five Smooth Stones (Shields way) and Shields of Gold (Stones way) get one line that doesn't pretend either would fail (with their card spent, Stones would win, and so would Shields on Abishai): "This time, answer [their card] first: negate it with [ours]."
   - Words: on the Stones way it is negating their negate. On the Shields way their card's negate did nothing (Shields of Gold has no ability, p. 58): it only discarded it, so the lines say ours undoes the discard.
   - Why their protection doesn't stop ours: the protection is on the Charioteers, not on their enhancement (p. 53). No line says "a negate isn't harm" (a negate targets the card too, p. 58).
6. **The effect (script):** their enhancement is stamped Negated, and the good enhancement comes back from the discard pile into battle.
7. **Each way finishes.**
   - **Stones:** its discard comes back, so they get Special Initiative again ("Five Smooth Stones is discarding their last character again"), with nothing left to play. The learner discards the Charioteers (the Sword follows), as now.
   - **Shields:** Abishai is 10 / 10 against 9 / 10 again, winning. They pass (Make Bricks doesn't match their black brigade), as now.
8. **Win, the soul, Son of God, outro:** unchanged, except that their negated enhancement is discarded with the battle on both ways (p. 94). The end screen adds the negate war to what was learned.

Numbers check (both new cards 0 / 0): Stones on a 6 / 6 is 8 / 6 against 9 / 10, after their negate 6 / 6, after ours 8 / 6 with the Charioteers gone. Shields on Abishai is 10 / 10 against 9 / 10, then 8 / 8, then 10 / 10 again. With their card spent, Stones (any Hero) or Shields on Abishai would also win, which is why the guardrail at our negate says "this time", not "won't work".

## Non-goals and anti-goals
- No new engine features: `playEnhancement`, `setNote` (the Negated stamp), `discard` and `moveCard` into battle already exist.
- Lessons 1 to 5 are unchanged. Turns 1 to 4 change only by the deal above.
- Never "immune" or "ignore" in a line or card (Tim, 12/02).
- The learner never has to pick the target of a negate from a menu. The script stamps it, as lesson 2 stamps Goliath's.

## Approaches
1. **Their enhancement on both ways, then ours** (chosen, Tim's rule). Every learner sees the whole war and still makes the choice that matters.
2. Negate only in Special Initiative (Tim's first wording). Half the learners would never see it.
3. Drop the Shields way and make turn 5 Stones only. That loses the only place the lesson shows numbers beating protection.

## Left to the builder
Step ids, exact lines (house rules: two sentences, 125 characters, natural voice, numbers named where the route fixes them), the deck order that deals the new cards, and the tests (every route of the new branch, the numbers at each beat, the guardrail lines).
