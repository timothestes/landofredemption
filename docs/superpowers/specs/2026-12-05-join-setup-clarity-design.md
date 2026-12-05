# Join setup clarity — design

**Date:** 2026-12-05
**Status:** Implemented
**Branch:** `feat/join-setup-clarity`
**Follow-up:** `2026-12-05-decklists-without-deck-check-design.md` (change B, on a branch stacked on this one)

## 1. Problem

A host ran three events this weekend and no player was asked for a deck. They were category
**Unofficial**, which `categoryDefaults` gives `deck_format = "Other"`. The join page only shows
the deck picker when `require_decklists` is true, and nothing lets an Unofficial host turn that on
from where they set up joining:

- **QR Join dialog** ([`components/ui/QRJoinDialog.tsx`](../../../components/ui/QRJoinDialog.tsx)):
  Format is read-only with "Set in the Settings tab". The "Require decklist to join" checkbox is
  disabled for `Other`, and its hint says "Choose a format above to require a validated
  decklist", but nothing above can be chosen.
- **Add Tournament** ([`tournament-form-modal.tsx`](../../../components/ui/tournament-form-modal.tsx),
  [`app/tracker/tournaments/page.tsx:157-164`](../../../app/tracker/tournaments/page.tsx)): never
  asks an Unofficial event for a format.
- **Settings** ([`TournamentSettings.tsx:482-502`](../../../components/ui/TournamentSettings.tsx))
  is the only place the format can be set, on another tab, with nothing pointing there.

Production, read-only, 2026-12-05:

- All **20** Unofficial events ever created have `deck_format = 'Other'` and
  `require_decklists = false`. No host has ever found the Settings format select.
- **10** Unofficial events were created in the last 60 days. **2** of them hold **14** deck
  submissions between them, every one attached by the host (`source = 'host'`) and none with a
  verdict. That is the workaround: the host finds each player's deck and attaches it, which only
  works for decks the host can read, so players had to make their decks public.

## 2. Decisions

| Question | Ruling |
|---|---|
| Where an Unofficial event's format can be set | Add Tournament, the QR Join dialog, and Settings. |
| Who computes the change | The dialog saves through a new server action that calls `planEventTypeChange`, the function Settings already uses. No second copy of the rules. |
| Official categories | Read-only in the dialog, as today. Their name implies the format. |
| No category (legacy: 243 rows, newest June 2026, none with a join code) | Read-only in the dialog, pointing at Settings. **Judgment call:** "not name-frozen" also covers `category = null`, but a format save on such a row would have to set `category = "Unofficial"` as a side effect, and Settings itself requires a category before a format. Only `category === "Unofficial"` gets the select. |
| Protecting stored verdicts | The select is disabled only when the **stored format has a deck check** (a `FormatId`) **and** lists **with a deck check result** (`is_legal` not null) are on record. Only those carry verdicts that a format change would leave stale. On an `Other` event every list has `is_legal = null`, and so does a list hand-attached before a format was picked, so neither locks: a host who picks T2 by mistake on an event with hand-attached lists can still pick it back. The server action counts the same way. Settings keeps its warn-only rule from #257. |
| When the format saves | Immediately on change, whether QR Join is enabled or not. It is a tournament setting shared with Settings, not a join knob held until Enable. |
| Create form | Format defaults to `Other`. An Unofficial event created with a real format starts on that format's score and round length (`categoryDefaults` of the matching standard category: Unofficial + T2 starts at 7 souls and 75 minutes). Require-decklists stays off for Unofficial (`requireDecklistsDefault`): turning it on is the dialog's job, where the copy says what it means for players. Changing the format later, in the dialog or Settings, follows the Settings rule and re-seeds nothing. |

### 2.1 Reconciling with #257

[#257](2026-07-28-tournament-event-type-settings-design.md) removed the dialog's format select so
Settings would own category and format. Its two concerns were (1) the dialog wrote `deck_format`
directly and could desync it from an official event's frozen name, and (2) the "no format, no
required decklists" invariant had to hold. Neither comes back:

- Official categories stay read-only, and the server refuses a format change on any category but
  `Unofficial` (`not_unofficial`).
- The write goes through `planEventTypeChange`, so the invariant (and everything else Settings
  applies) holds by construction.
- `updateJoinSettingsAction` still never writes `deck_format`; its test stays green.

Settings remains the owner of category, tier, location and date. The dialog gains exactly one
write: an Unofficial event's format. The July spec gets "Amended 2026-12-05" notes on the three
statements this makes false: §2 goal 4, §6's first bullet, and §6's "Resulting boundary".

## 3. Behaviour

### 3.1 QR Join dialog

Order unchanged: QR/code/counters (when enabled), Format row, decklist checkbox, footer.

**Format row**, by category:

| Category | Control |
|---|---|
| `Unofficial` | `<select>`: Limited, Unlimited, Teams, T2, Paragon, Other (the `FORMAT_IDS` plus `Other`, same labels as Settings). Full width, `min-h-11`. |
| `Unofficial`, stored format has a deck check, lists with a deck check result on record | Same select, disabled, with the lock note under it. |
| Official (`isNameFrozen`) | Read-only box as today; right-hand note "Set by the category". |
| `null` | Read-only box as today; right-hand note "Set in the Settings tab". |

Picking a value saves at once:

1. Local format updates; `saving` disables the select and the checkbox.
2. `setUnofficialFormatAction(tournament.id, value)`.
3. On failure: roll the select back, show the error in the dialog's existing error line.
4. On success: format takes `res.deckFormat`. If QR Join is enabled, the checkbox takes
   `res.requireDecklists`. If not, the checkbox keeps the host's unsaved choice unless the new
   format cannot require one (`joinSetupView(...).canRequire === false`), in which case it
   clears. Then `onTournamentUpdated()`.

**Decklist count when not enabled.** Stats poll only while a code is live today. The effect now
fetches `getJoinStatsAction` once on every open, and keeps the 5s interval only when enabled. A
host can attach decks before enabling QR Join, and those with a result count for the lock.
`getJoinStatsAction` returns a third count, `checked` (lists with `is_legal` not null), beside
`joined` and `submitted`; the lock reads `checked`, the Decklists tile still shows `submitted`.

**Re-sync effect.** `tournament.deck_format` comes out of the open/re-sync effect's dependencies.
The dialog sets its own state from the action's answer; re-running on the refetch would reset an
unsaved checkbox to the persisted value.

**Checkbox.** Label unchanged ("Require decklist to join"). Enabled when
`joinSetupView(...).canRequire`; the hint under it always says what players will see (§5).

No state points the host at a disabled control: the lock note sends them to Settings (a
different tab, always editable), and a locked select always has a real format, so the checkbox
under it is enabled and its hint never says "pick a format above".

### 3.2 Add Tournament

When the checked categories include `Unofficial`, a Format select appears directly under the
Categories group: same options as above, default `Other`, reset to `Other` each time the modal
opens. Label "Format" when Unofficial is the only category, "Unofficial format" when several are
checked (the official ones derive their own). Hint under it (§5).

The submitted item for the Unofficial row carries `deckFormat`. In `page.tsx` the existing
`if (category) { … }` guard (line 157) stays; inside it, the four derived columns come from a new
pure helper instead of the inline block, so it is only ever called with a category:

```ts
// utils/tournament/categoryDefaults.ts
export function newTournamentFields(
  category: string,
  unofficialFormat?: FormatId | "Other"
): { deck_format: FormatId | "Other"; max_score: number; round_length: number; require_decklists: boolean }
```

For `Unofficial` with a real format, the score, round length and format come from
`categoryDefaults` of the standard category that format is played as (Limited → "Type 1 Limited",
Unlimited → "Type 1 Unlimited", Teams → "Teams", T2 → "Type 2", Paragon → "Paragon"). Otherwise
they come from `categoryDefaults(category)` as today. `require_decklists` is always
`requireDecklistsDefault(category)`.

### 3.3 Settings

Unchanged.

## 4. Server rules

New action in [`app/tracker/tournaments/actions.ts`](../../../app/tracker/tournaments/actions.ts),
next to `updateJoinSettingsAction`:

```ts
export async function setUnofficialFormatAction(
  tournamentId: string,
  format: string
): Promise<{ success: boolean; deckFormat?: FormatId | "Other"; requireDecklists?: boolean; error?: string }>
```

In order:

1. `format` not in `FORMAT_IDS` and not `"Other"` → `invalid_format`, before any read.
2. `requireHost(tournamentId)` → `not_found`.
3. User-client read of `name, tier, category, city, state, deck_format, max_score, round_length,
   require_decklists, created_at`; no row → `not_found`.
4. `category !== "Unofficial"` → `not_unofficial`.
5. `normalizeTournamentFormat(deck_format) ?? "Other"` equals `format` → success with the current
   values, nothing written, no submission count.
6. Only when the stored format is a `FormatId`: admin head-count of
   `tournament_deck_submissions` for the tournament with `.not("is_legal", "is", null)` (lists with
   a deck check result); `> 0` → `decklists_submitted`.
7. `planEventTypeChange(row, { tier, category: "Unofficial", city, state, unofficialFormat: format },
   { maxScoreLocked: true })`. With the category unchanged no setting re-seeds; the flag only
   records that this edit never touches `max_score`.
8. Write `{ deck_format: plan.deck_format }` plus `require_decklists` when the plan has it. Nothing
   else (`name`, `category`, `tier`, `city`, `state` are never in the patch). `.select("deck_format,
   require_decklists").maybeSingle()`; no row → `not_found`.
9. Return the written values.

Enforcement: the dialog disables what the server refuses; the server is the authority.
`updateJoinSettingsAction` is unchanged apart from its error text on the client.

## 5. Copy

The dialog's strings live in a new pure module so they can be tested without a DOM:

```ts
// utils/tournament/joinSetup.ts
export interface JoinSetupInput {
  category: string | null;
  format: FormatId | "Other";   // as the dialog shows it (initialFormat, then the saved value)
  requireDecklists: boolean;    // the checkbox
  checked: number;              // lists on record with a deck check result
}
export interface JoinSetupView {
  formatControl: "select" | "locked" | "readonly";
  formatNote: string | null;
  canRequire: boolean;          // this PR: format !== "Other"
  requireHint: string;
}
export function joinSetupView(input: JoinSetupInput): JoinSetupView;
```

| Where | When | Text |
|---|---|---|
| Format note | Official category | Set by the category |
| Format note | No category | Set in the Settings tab |
| Format note (under the disabled select) | Unofficial, format with a deck check, lists with a result on record | Decklists are already in. Change the format in the Settings tab. |
| Checkbox hint | Can require, on | Players sign in and submit a deck that passes deck check for {format}. |
| Checkbox hint | Can require, off | Players will be asked for a name only. |
| Checkbox hint | Unofficial, `Other` (select open) | Players will be asked for a name only. Pick a format above to require a decklist. |
| Checkbox hint | Official, `Other` (draft, sealed) | Players will be asked for a name only. This category has no deck check. |
| Checkbox hint | No category, no format | Players will be asked for a name only. Set a format in the Settings tab to require a decklist. |
| Error `not_unofficial` | | This event's format comes from its category. Change it in the Settings tab. |
| Error `decklists_submitted` | | Decklists are already in. Change the format in the Settings tab. |
| Error `format_required` (reworded) | | Pick a format before requiring decklists. |
| Create form label | Unofficial only / several categories | Format / Unofficial format |
| Create form hint | | Sets the deck check for decklists, and the starting souls and round length. Other means no deck check. |

`{format}` is `FORMATS[id].label`. The old hint "Choose a format above to require a validated
decklist." is deleted.

Styling: the select uses Settings' `inputClasses` (border turns `primary/60` on focus, no ring)
plus `min-h-11`. The disabled state is `opacity-60`. No new colour; the lock note is
`text-xs text-muted-foreground`.

## 6. Files

| File | Change |
|---|---|
| `utils/tournament/joinSetup.ts` | New: `joinSetupView`. |
| `utils/tournament/categoryDefaults.ts` | New: `newTournamentFields`. |
| `app/tracker/tournaments/actions.ts` | New: `setUnofficialFormatAction`; `getJoinStatsAction` also returns `checked`; `FORMAT_IDS` added to the formats import, one import line for `planEventTypeChange`. |
| `components/ui/QRJoinDialog.tsx` | Format select for Unofficial, `handleFormatChange`, stats fetch on open (with `checked`), effect deps, copy via `joinSetupView`, three error strings. |
| `components/ui/tournament-form-modal.tsx` | Format select when Unofficial is checked; `deckFormat` on the Unofficial item. |
| `app/tracker/tournaments/page.tsx` | Item type gains `deckFormat?`; the derived columns come from `newTournamentFields` inside the existing `if (category)` guard. |
| `docs/superpowers/specs/2026-07-28-tournament-event-type-settings-design.md` | "Amended 2026-12-05" notes on §2 goal 4, §6's first bullet and §6's "Resulting boundary". |

## 7. Edge cases

- **Real format → `Other` with the requirement on** (the event's format was set elsewhere, no
  checked lists on record): the plan forces it off; the dialog shows the checkbox cleared and
  disabled from the action's answer.
- **A checked list lands between the last poll and the host's pick:** the action counts and
  refuses with `decklists_submitted`; the select rolls back.
- **Host attached decks to a real-format event before enabling QR Join:** they carry verdicts and
  count, so the select is locked even with no code. (Settings' warning counts every list on record;
  the lock counts only the ones with a result.)
- **Host attached decks to an `Other` event:** they have no verdict; the select stays open.
- **Mis-pick:** on an `Other` event with hand-attached lists, the host picks T2 by mistake. Those
  lists still have no result, so the select stays open and the host can pick Other again. A deck
  attached after the pick does get a result, and from then on the select is locked.
- **Players joined by name only, no decklists:** the format can still change.
- **Event started:** the dialog is not rendered (page condition), so the question does not arise.
- **Stats call fails:** count stays 0 and the select stays open; the server still refuses.
- **Settings open in another browser tab (known hazard, no code change here):** Settings loads the
  event once per visit and writes its plan from the client. If the host changes the format in the
  dialog in one tab and then saves Settings in another tab that still holds the old format, the
  Settings save writes its stale plan. With the requirement turned on in the dialog meanwhile, the
  result can be `deck_format = 'Other'` with `require_decklists = true`, which today makes the event
  unjoinable for every player. Change B removes that consequence for Unofficial events (a required
  list with no format is then collected without a check); it does not make Settings re-read.

## 8. Out of scope

- Collecting decklists on an `Other` event: change B.
- Changing an official category's format, or any category, from the dialog.
- Re-checking stored verdicts when the format changes (still warn-only, per #257).
- A link from the dialog to the Settings tab.
- Making Settings re-read the event before it saves (the two-tab hazard above).

## 9. Tests (written first)

**`utils/tournament/__tests__/joinSetup.test.ts`** (new). Each row of the §5 table asserted
literally: official → `readonly` + "Set by the category"; `null` → `readonly` + "Set in the
Settings tab"; Unofficial with no checked lists → `select`, note null; Unofficial with a real
format and 1+ checked lists → `locked` + note; Unofficial with a real format and no checked lists
→ `select` (the mis-pick can be undone); Unofficial with `Other` → `select` whatever the count;
`canRequire` false for `Other`, true otherwise; on/off hints; `T2` reads "T2"; no locked state
comes with a hint that says "Pick a format above".

**`utils/tournament/__tests__/categoryDefaults.test.ts`.** `newTournamentFields`: Unofficial +
`T2` → `deck_format: "T2"`, 7 souls, 75 minutes, `require_decklists: false`; Unofficial +
`Paragon` → 40 minutes; every `FormatId` round-trips as the Unofficial format; Unofficial with no
format or `Other` → `Other`, 5 souls, 45 minutes; an official category ignores the argument
(`Type 2` + `Paragon` → `T2`, decklists on).

**`app/tracker/tournaments/__tests__/joinHostActions.test.ts`**, new `setUnofficialFormatAction`
block:

- `"Sealed"`, `""` and `"T1"` → `invalid_format`, no client created.
- Not the host → `not_found`, nothing written, admin client untouched.
- Official category, and `null` category → `not_unofficial`, nothing written.
- Stored format `T2` with a checked list on record → `decklists_submitted`, nothing written; the
  count filters on `is_legal` not null.
- Stored format `T2` with no checked lists → saved (undoing a mis-pick).
- Stored format `Other` with submissions on record → saved; the count is never read.
- Same format as stored → success, no update, no count.
- `Other` → `T2` → update called with exactly `{ deck_format: "T2" }`.
- `T2` with the requirement on (no lists) → `Other` → `{ deck_format: "Other", require_decklists:
  false }` (change B flips this one).
- No update payload ever has `name`, `category`, `tier`, `city` or `state`.

And a new `getJoinStatsAction` block: it returns `joined`, `submitted` and `checked`, the last from
a query that filters on `is_legal` not null; a non-host gets zeros and the admin client is never
touched.

Existing `updateJoinSettingsAction` and `planEventTypeChange` tests stay unchanged and green.

## 10. Owed browser checks

Not run: each creates events, participants and decks in production. Whoever runs them uses a
throwaway Unofficial event and deletes it afterwards from the tracker list (deleting the
tournament removes its participants, submissions and attach rows), and deletes any test deck from
My Decks. At 375px wide, light and dark:

1. New Unofficial event, open QR Join, pick T2: the checkbox unlocks on the same screen and the
   hint reads "Players will be asked for a name only."
2. On an event already set to T2: tick the box, then pick Paragon, then Enable. The saved event has
   `require_decklists = true` (the case the effect-deps change exists for: check the checkbox is
   still ticked after the refetch, and that a phone joining sees the deck picker).
3. Attach a deck by hand on that event, reopen QR Join: the select is locked with the note.
4. On an Unofficial event left at Other, attach a deck by hand, reopen QR Join: the select is open.
   Pick T2: it is still open (the attached list has no result), and Other can be picked back.
5. Open QR Join on an official event and on a legacy no-category event: read-only rows and hints.
6. Add Tournament with Unofficial + Paragon: Settings shows Paragon, 40-minute rounds. Unofficial +
   Type 2 together: only the Unofficial row took the picked format.
