# Learn to Play: lesson polish (December 2026)

The site owner played the lessons and asked for six changes on 2026-12-16. He approved the design below the same day ("Get subagents working on each of these please"), with one correction: Lost Souls get no icon.

His words:

1. "utilize the new organize button to clean up where things land in the territory after they are placed there, for both players"
2. "change the ... animation to a spinny circle one. ... doesn't really read as waiting for opponent to do something."
3. "in the 1st lesson, dedicate some time to blowing up a card to be large and highlighting each section of a card and being very explicit about the structure of a card."
4. "when introducing new card types, adding their icon to the speech bubble."
5. "going to battle bumps baboony around which is a little jarring"
6. "when baboony tim disappears then reappears quickly it can be jarring. what should we do?"

## 1. Territories tidy themselves

- Once a card has landed in a Territory, that Territory is laid out with the Organize layout (`app/shared/layout/territoryArrange.ts`), the same one the button uses. Both seats, all seven lessons.
- Never while a battle is open. Cards home from a battle are tidied once it has closed.
- A Dominant put in Territory only to be discarded does not set it off.
- It happens by itself. Learners do not see the Organize button.
- It replaces the spots written by hand in the lesson scripts.
- On a phone, Territory is about one card tall, so Organize gives one overlapping row. That is accepted, as long as every card a step asks for can still be pressed.

## 2. A spinner in place of the dots

Two places show three dots: the "Opponent is thinking" note (`OpponentThinking.tsx`) and BaboonyTim's balloon, where Next would be (`TutorBubble.tsx`, `waiting`). Both become a small spinning circle.

## 3. A card, close up (lesson 1)

After the lines about the learner's hand and before the first attack, one card fills the table and each part of it lights up in turn. The card is Tola: he is in the opening hand, he has an ability, and his 6/4 tells strength from toughness where Samson's 10/10 cannot.

The approved lines, word for word:

- "Let's take a closer look at a card. This is Tola." (the whole card)
- "The cross means he's a Hero." (the icon in the corner box; the line carries the cross icon)
- "6 is his strength, how hard he hits. 4 is his toughness, how much he can take." (the numbers)
- "The colour of this box is his brigade. Tola is gold." (the corner box)
- "This is his special ability. His lets you draw 2 cards." (the ability text)
- "And this is the Bible verse he comes from." (the verse and reference)

Later lines in lesson 1 that explain the same things are shortened or cut, so the lesson does not grow much.

## 4. An icon for each new card type

A line that introduces a card type carries its icon, drawn in the line as Heroes, Evil Characters, enhancements and weapons already have it. To add: Dominants where they first come up (lessons 1 and 2), Fortresses and Artifacts (lesson 7). Not Lost Souls.

## 5 and 6. BaboonyTim keeps his seat

- While the opponent is thinking he stays where he was, sitting quietly with no balloon. Only the balloon comes and goes. Today he vanishes until their first card lands, 14 times in lesson 1.
- He has one spot for a whole battle: one glide in when the zone opens, one glide out when it closes.
- He still never covers a card the learner needs. The cost, which the owner was told: he is sometimes further from the card he is talking about.

## Approaches considered

- **Organize:** running the real layout (picked), or rewriting the hand-placed spots to look like it. The second goes stale whenever the layout changes, and cannot help with where a learner drops a card.
- **The close-up:** a part-by-part close-up over the table (picked), or ringing parts on the side preview. The preview is small on a desktop and not there on a phone.
- **BaboonyTim while the opponent thinks:** stay seated (picked), fade out and in, or leave it. Fading still has him come and go.
