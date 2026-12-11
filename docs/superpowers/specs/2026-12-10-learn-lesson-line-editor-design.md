# Lesson line editor (/admin/lessons)

Date: 2026-12-10. Asked for by the site owner: "is there a place in this app where I can see all the lesson flow in one place and easily update it as needed? I'm concerned it might be spread out and hard to edit and I basically have to rely on you." Proposal accepted with "build it please".

## Intent

The seven Learn to Play lessons are TypeScript scripts of 900 to 1,800 lines each. BaboonyTim's lines are mixed in with deck orders, expectations and branches, and many are shared constants, so a script does not read in play order. The owner can't read a lesson end to end or reword a line without an agent.

## Goals

- One page that shows a lesson end to end, in play order: every step, what BaboonyTim says (his own line, the "not that one" refusals, the per-card refusals, the phase refusal, the end screen), what the learner must do, what the opponent does, and each route of a branch indented under it.
- Reword any line there and have it live for learners on save, with no deploy.
- Step ids on show, so the owner can point an agent at an exact step for a change the page can't make.

## Non-goals

- Changing what happens: cards, decks, steps, order, routes, expectations, moods, pointing. Those depend on each other and on the rules, and a wrong edit can leave a lesson stuck. They stay in code.
- Lesson titles and the /learn outline (registry.ts).
- Writing edits back into the TypeScript. If that is ever wanted, a script can bake the table into the scripts.

## Anti-goals

- An edit that breaks a learner's lesson. Wording is the only thing an edit touches, and the lesson plays with the original wording when the edits can't be read.
- An edit that sends learners back to the start of a lesson. The saved-place fingerprint (runner/lessonResume.ts) covers the whole script, wording included, so it is taken from the code's lesson, never the edited one.

## Approaches

1. **Database overrides keyed by the line's words (chosen).** Table `lesson_line_edits (lesson_id, original, text)`. An edit replaces every line in that lesson whose code text is exactly `original`. It goes live on save. Keying on the words, not the step, keeps lines that are meant to be the same the same: the runner and the look-back list compare lines by their words (a turn's goal kept up through its phase steps, the "seen" timer in useLessonRunner), and shared constants such as "Heroes attack. Evil Characters block." are one edit. When an agent later rewords a line in code, the edit stops matching and shows on the page as "no longer in the lesson", so code wins and nothing is silently overwritten.
2. Database overrides keyed by step id and slot. One place at a time, but a shared line needs one edit for every place it's used, and editing one copy breaks the "same words" logic above. Rejected.
3. Edits written to the TypeScript (a commit per save). The scripts stay the single truth, but every edit waits for a deploy and needs GitHub credentials on the server. Rejected: the owner asked for edits that don't depend on an agent.

## How it works

- `app/learn/lessons/lineEdits.ts` (pure): one walker over every line of a lesson (`mapLessonText`), so the editor and the player can't disagree about which lines are editable. `withLineEdits` applies edits, `lessonLineCounts` lists the lines, and `checkLine` holds the save rules. Inline icons (the cross, the dragon and so on) appear as `{hero}`-style tokens in the editor.
- Save rules: not empty; 400 characters at most; never "immune" or "ignore" (house rule, see `__tests__/cards.test.ts`); no `{…}` placeholder the original didn't have. Warnings, not errors: over 125 characters (may not fit one bubble on a phone), and a dropped `{next}`.
- Player: `LessonLayer` reads the lesson's edits through the browser Supabase client while BaboonyTim's frames preload, and holds the runner until both are done. The edits are given up after 2.5 s, and the original wording is used for that session, so a slow database never changes a line already on screen.
- Page: `/admin/lessons?lesson=<id>`, superuser only (404 for anyone else, like /admin/permissions). Linked from the permissions portal.
- RLS: anyone may read (learners can be signed out); only `is_superuser()` may write.
- Lines shared between lessons (added 2026-12-11, owner's call): an edit row stays per lesson, but when a line's script words appear in other lessons too, the editor offers to change them as well. Save and "Back to the script's words" then write or delete the row in each ticked lesson.
  - Lessons that say the same words as this one now: ticked by default (the owner's call).
  - Lessons that word it differently now: a second box, unticked, which lists what each says. A difference made on purpose survives a stray Enter (review finding).
- Usability pass (2026-12-11, from a UX review):
  - Unsaved drafts: a prompt before they are lost, whether by a link, a reload, opening another line or Esc.
  - The edit box: grows with its line; Enter saves; an icon row puts in a `{hero}`-style token at the cursor; a misspelt icon name gets "Did you mean".
  - A preview of the bubble at its computer and phone sizes.
  - Turns numbered as the step names number them.
  - Route headings repeated wherever a route's steps start again, and choices listing their routes.
  - Search: matches icon-free text, marks the words it matched, and keeps the turn and route headings above each result.
  - A filter that shows only edited lines, and an edit count on each lesson button.

## Left to the builder

The page's exact look, within the admin pages' existing style (PermissionsPortal, the catalog editor).
