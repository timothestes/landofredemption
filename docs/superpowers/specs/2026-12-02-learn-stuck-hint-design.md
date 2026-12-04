# Learn: no dim on the learner's move, and a hint when stuck

Approved by Tim 2026-12-02 ("Yes, go ahead"). Small change; lands in PR #802 (lesson 6).

## Why
Tim, on lesson 6: "This is grayed out when I'm supposed to figure out what hero to attack with. It makes it hard to know what I'm supposed to do. Maybe we don't gray things out? And if they are having trouble, maybe after like 10 s we give them a hint about what to do? … maybe we shouldn't dim the screen as often?"

The dim is the ring's own shadow (`LessonHighlight`): everything but what BaboonyTim points at goes dark. In lessons 1–5 he points at the card or button to use, so it works as a spotlight. Lesson 6 makes the learner choose, and he points at the goal (their soul, Loyalty of Jonathan), so the dim hides the choices. 37 of lesson 6's 44 action steps point somewhere other than the card to move, or at nothing.

## Goals
- The table is never dimmed while it is the learner's move (`status === 'do'`), in every lesson. The ring and its glow stay.
- Lines the learner only reads (say, opponent, stopped) keep the dim, as now.
- After 10 s on an action step with nothing done, BaboonyTim gives a hint: a line saying what to do, and a ring round every card or button the step would take.
- One hint per visit to a step.

## Non-goals and anti-goals
- No new lines to write. The hint is the step's first `notThatOne` line, less a leading "Not quite." / "Not that." / "Not that one." (127 of the course's 188 action steps start that way; the rest already read as plain instructions).
- The hint never chooses for the learner and never gives a trap away: it rings everything the step accepts (Joab and Sibbechai; Royal Parade and Bravery of David), never only the right one.
- No hint on say or opponent lines. No hint repeating on a timer.
- No change to what a refused move says.

## Design
- **Dim:** `LessonHighlight` takes several rects and a `dim` flag. `LessonLayer` passes `dim` only off the learner's move.
- **What the hint rings** (pure, from the live gate):
  - a step that waits for a phase (the gate has `phases`) rings the phase bar only, not the optional moves beside it (t1-to-battle and t5-to-battle allow Heroes to territory but ask for Battle);
  - otherwise every card the gate lets move or open a menu on, and every live control.
  - A card still in a deck is ringed where a window shows it, or not at all. `draw` on touch is the deck, as the pointer already does.
  - If nothing measures (all off the table), the step's own ring stays.
- **When:** the clock starts when the line has finished typing (TutorBubble reports it), and starts again at every new line (a refused move says one) and after every press on the table. It never runs while a card is held, the table is moving, or the learner is looking back at an earlier line.
- **How long** (Tim, 12/03): 10 s when the step takes one thing, 20 s when it is a choice. A choice is more than one thing the hint would ring, with a phase step's optional moves counted alongside the phase bar. Lesson 6's choice steps are meant to be thought over and read up on. Reading another card in the preview pane starts the clock again: someone reading isn't stuck.
- **Once shown:** the hint line types out with a question face (no hop, no head shake), and its rings stay for the rest of the step, through any refusal line. Leaving the step ends it; coming back to it later (a rewind) starts the clock fresh.

## Approaches considered
1. **Turn the dim off on action steps; hint from the existing wrong-move line, in the play layer** (chosen). The runner stays pure and its saved position untouched. The timer is UI state.
2. **Point lesson 6's choice steps at the choices instead.** That fixes two screenshots, not the rule, and a pointer on one card still dims the others in a several-card choice.
3. **Put the hint in the runner (a `stuck` flag in progress).** The hint would then be in saved positions and the runner's tests, but `highlight` is a single target, so it would need a new many-target kind. More change for a UI timer.

## Left to the builder
File names, the hook's shape, and how the balloon keeps off several rings (first ring as its target, the rest as rects to avoid).
