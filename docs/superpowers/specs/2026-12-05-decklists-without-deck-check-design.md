# Decklists without a deck check — design

**Date:** 2026-12-05
**Status:** Implemented
**Branch:** `feat/decklists-without-deck-check`, stacked on `feat/join-setup-clarity`
**Builds on:** [`2026-12-05-join-setup-clarity-design.md`](2026-12-05-join-setup-clarity-design.md) (change A)
**Merge order:** after the private-deck fix (`fix/attach-publish-private-deck`). That fix makes
`attachDeckToParticipantAction` refuse someone else's private deck before writing anything, and
stops publishing from copying one. This change makes lists without a verdict common on `Other`
events, and the host-side attach path must already be safe when it ships.

## 1. Problem

After change A an Unofficial host can pick a format and require decklists. A host whose event
has no format of ours (a house format, a theme night, a mixed event) still cannot: `Other` means
"no decklists at the door". The rule comes from #257's invariant, which was right when a required
list had to pass a deck check, because `submitToTournament` bounces every player with
`decklist_required` on an event with no format.

Hosts want the lists anyway. In the last 60 days, 2 of the 10 Unofficial events hold 14 lists,
all attached by the host by hand and none with a verdict (production, read-only, 2026-12-05). The
host can only attach a deck they can read, so players had to make their decks public. The
host-side precedent already exists: `attachDeckToParticipantAction` snapshots a deck on a
format-less event with `is_legal = null`.

## 2. The rule

One function decides whether an event may require a decklist, and every place that turns the
requirement on asks it:

```ts
// utils/tournament/categoryDefaults.ts
/** Whether an event may require a decklist to join. A format means the list is deck-checked. No
 * format still collects lists, except at an official draft or sealed event, whose decks are built
 * after the roster is set. */
export function canRequireDecklists(category: string | null, deckFormat: string | null): boolean {
  const format = normalizeTournamentFormat(deckFormat);
  if (format !== null && format !== "Other") return true;
  return !isNameFrozen(category);
}
```

An official category resolves to `Other` only when it is draft, sealed or closed deck
(`categoryDefaults`), so "official and no format" is exactly the sealed-product case.

## 3. Decisions

| Question | Ruling |
|---|---|
| #257 invariant ("no format → requirement forced off") | Narrowed to `!canRequireDecklists(next.category, deck_format)`. Unofficial or no-category events with `Other` may now keep the requirement; official draft and sealed may not. The July spec gets "Amended 2026-12-05" notes on §4's hard invariant and on §6's `updateJoinSettingsAction` bullets. |
| Official Booster Draft / Sealed Deck / Closed Deck | **Cannot require lists.** The requirement gates *joining*, and in these events the deck does not exist until after joining: the Pods button builds draft pods from the joined roster ([`TournamentTabs.tsx:196`](../../../components/ui/TournamentTabs.tsx)), then players open product and build. Requiring a list would hold the roster hostage to deck building. Production agrees: 22 draft/sealed events, none with the requirement on, none with a single submission. A host who wants lists afterwards attaches them, as today. |
| Guests | **Still refused** when a list is required. A list is one of the player's saved decks (or a photo saved as one), and changing it later is account-bound; a guest has no account to hold it. `tournament_guest_join` refuses in SQL as well, so allowing it would need a migration and a guest deck store. |
| Unresolved cards on a no-check list | Not detected. No check means no check: the snapshot is the deck's rows as saved. |
| Empty deck | Accepted. The roster shows "0c" beside every list, so the host sees it. |
| `attachDeckToParticipantAction` | **Untouched by this change.** Its no-format branch already snapshots without a verdict, and the private-deck fix owns its access rule. |
| SQL | **None.** `tournament_qr_join` only checks `p_snapshot is not null` when decklists are required, and `is_legal` is nullable. No constraint ties `require_decklists` to `deck_format`. Migration 138 is not used. |
| Error code | `updateJoinSettingsAction`'s `format_required` becomes `category_no_decklists`: the only events still refused cannot fix it by setting a format. |

## 4. Behaviour

### 4.1 Host: QR Join dialog

`joinSetupView` (from change A) computes `canRequire = canRequireDecklists(category, format)`.
The format lock is unchanged: it fires only with a real stored format and lists with a deck check
result on record.

- Unofficial with `Other`: the checkbox is enabled. On, the hint says players submit a deck with
  no deck check.
- Official draft/sealed: the checkbox stays disabled, and the hint says why. If such an event
  somehow already requires lists (none does in production), the box stays usable so the host can
  untick it: `joinSetupView` returns `canToggle = canRequire || requireDecklists`, and the dialog
  disables the box on `!canToggle`, not on `!canRequire`.
- No category, no format: the checkbox is enabled (the rule allows it); Format stays read-only.
- Unofficial `T2` with the requirement on → `Other`: the requirement stays on.
  `setUnofficialFormatAction` returns `requireDecklists: true`.

### 4.2 Player: join page

- **Join form.** Unchanged except one line under the "Decklist" label when the event has no
  check format (§7). [`DeckPicker.tsx`](../../../app/join/[code]/DeckPicker.tsx) needs no change:
  `isCompatible` already treats `null`/`Other` as compatible with every deck, so there is no
  "Different format" section. Its Community and Link tabs offer other players' public decks, as
  on a checked event.
- **Photo tab** ([`PhotoDeckSource.tsx`](../../../app/join/[code]/PhotoDeckSource.tsx)): already
  passes no `eventFormat` to `createDeckFromScanAction` for `Other`, so nothing blocks the save.
  The button reads "Saving…" instead of "Checking…" while saving when `eventFormat` is null, and
  the component's doc comment says the check happens only when the event has a format.
- **Registered view.** `LegalityBadge` already renders nothing for `null`. "Edit cards" and "Use a
  different deck" work as on a checked event.
- **Submission editor** ([`SubmissionEditor.tsx`](../../../app/join/[code]/SubmissionEditor.tsx))
  gains `checked: boolean` (JoinClient passes `info.deckFormat !== null && info.deckFormat !==
  "Other"`). Unchecked: the intro and button copy change (§7). Its `deck_illegal` handling stays
  for every event: the host can switch the format in Settings while the editor is open, and the
  save is then checked. The `decklist_required` entry in its `MESSAGES` is deleted; nothing
  returns it any more.
- **PDF** (registered view and host modal): see §4.3.

### 4.3 Host: roster, submission, PDF, Settings

- **Roster dot** ([`LegalityDot.tsx`](../../../components/ui/LegalityDot.tsx)): grey for `null` as
  today; its title changes from "Legality unknown" to "Not checked".
- **Re-check all decklists** ([`ParticipantTable.tsx:357`](../../../components/ui/ParticipantTable.tsx)):
  shown only when the event has a check format (`normalizeTournamentFormat(tournamentFormat)` is a
  `FormatId`). `recheckAllSubmissionsAction` is unchanged and still answers `format_required`:
  there is nothing to check against.
- **Submission modal** ([`SubmissionModal.tsx`](../../../components/ui/SubmissionModal.tsx)): the
  issues block already shows only for `isLegal === false`. The edit intro drops "and checks it
  against the event's format" when the event has no check format.
  `updateSubmissionAsHostAction` already saves without a verdict; unchanged.
- **Submission view** ([`lib/tournament/submissionView.ts`](../../../lib/tournament/submissionView.ts)):
  grouping and sorting do not read the format. Unchanged.
- **PDF** ([`lib/tournament/submissionPdf.ts`](../../../lib/tournament/submissionPdf.ts)): today an
  event with no format always gets the Type 1 sheet, and the PDF service refuses a Type 1 sheet
  over 70 main or 10 reserve cards ([`lib/decksheets/limits.ts`](../../../lib/decksheets/limits.ts)),
  so a T2-sized house-format list could not be printed. `pdfDeckType(format, cards)`: the format
  goes through `normalizeTournamentFormat` first (so "Sealed" or "Booster Draft" strings count as
  no format); with no format the sheet is `type_2` when main > 70 or reserve > 10, otherwise
  `type_1`. `show_alignment` follows the sheet as today. With no verdict the seal is omitted as
  today.
- **Settings warning** ([`TournamentSettings.tsx:555-566`](../../../components/ui/TournamentSettings.tsx)):
  the text comes from a new pure `staleDecklistWarning(submitted, from, to)` in
  `utils/tournament/eventType.ts`. From a format with a check: today's text, unchanged. From no
  format **to a format with a check**: the new §7 wording, pointing at Re-check all (which the
  new format makes visible). From no format to no format (`null` → `Other`): no warning; there are
  no verdicts and no check either way.
- **Start dialog** decklist summary counts lists regardless of format. Unchanged.
- **Publishing** already handles `Other` (copy format from the snapshot, `is_legal` null).
  Unchanged.

## 5. Server rules

| Rule | Enforced by |
|---|---|
| The requirement may be turned on only when `canRequireDecklists` | `updateJoinSettingsAction` (dialog) and `planEventTypeChange` (Settings, and the dialog's format save) |
| A required list on a no-format event is snapshotted without a check and never refused for legality | `submitToTournament` and `updateMySubmissionAction`, through `buildDeckSubmission(..., null)` / no `checkSnapshotCards` |
| A player may submit only a deck they own or one that is not private | `buildDeckSubmission`, with or without a format |
| Guests cannot join an event that requires a list | `joinAsGuestAction` and `tournament_guest_join`, unchanged |
| Lists change only before the event starts | `tournament_qr_join`, unchanged |

Details:

- **`updateJoinSettingsAction`** reads `category, deck_format`. No row → `not_found` (today a
  missing row falls through to `format_required`; with the new rule a `null` category would pass,
  so the missing row must be caught explicitly). `!canRequireDecklists(...)` →
  `category_no_decklists`. Turning the requirement off still skips the read.
- **`planEventTypeChange`**: the invariant line becomes
  `if (!canRequireDecklists(next.category, deckFormat)) requireDecklists = false;` with its comment
  giving the draft/sealed reason.
- **`buildDeckSubmission(admin, deckId, userId, tournamentFormat: FormatId | null)`**: with `null`
  it reads and access-checks the deck as today, skips `checkDeck`, and returns
  `isLegal: null, issues: [], hasUnresolvedCards: false`. `SubmissionBuild.isLegal` becomes
  `boolean | null`.
- **`submitToTournament`**: the "misconfigured event" branch (`format === null || "Other"` →
  `decklist_required`) is deleted; it passes `null` for no format, and `user.id` as the requester
  as before. The existing illegal check needs no change, since `isLegal === false` and
  `hasUnresolvedCards` are both false without a check.
- **`updateMySubmissionAction`**: the no-format `decklist_required` return is deleted. With no
  format, `verdict = null`, and the edit is saved with `p_is_legal: null, p_issues: null`, as
  `updateSubmissionAsHostAction` already does.

## 6. What happens to each piece

| Piece | Fate |
|---|---|
| #257 invariant + its two tests | Narrowed; both existing tests (Booster Draft, Type A → Sealed) still pass unchanged |
| `updateJoinSettingsAction` `format_required` | Becomes `category_no_decklists` via `canRequireDecklists`; adds `not_found` |
| `submitToTournament` `decklist_required` for no format | Deleted |
| `updateMySubmissionAction` `decklist_required` for no format | Deleted |
| `attachDeckToParticipantAction` | No change (the private-deck fix owns it) |
| `DeckPicker.tsx` | No change |
| `PhotoDeckSource.tsx` | Saving label, doc comment |
| `SubmissionEditor.tsx` | `checked` prop, copy, dead message removed; `deck_illegal` handling kept |
| `JoinClient.tsx` | No-check line on the join form; passes `checked` |
| `submissionView.ts` | No change |
| `submissionPdf.ts` | Sheet by size with no format |
| `SubmissionModal.tsx` | Edit intro wording |
| `LegalityDot.tsx` | "Not checked" title |
| `ParticipantTable.tsx` | Re-check button hidden with no check format |
| `recheckAllSubmissionsAction` | No change |
| `TournamentSettings.tsx` | Warning text from `staleDecklistWarning` |
| `QRJoinDialog.tsx` + `joinSetup.ts` | `canRequire` from the rule; new hints; error map |
| Guests | Still refused |
| Official draft/sealed | Cannot require lists |
| SQL | None; 138 unused |

## 7. Copy

| Where | When | Text |
|---|---|---|
| Dialog checkbox hint | No check format, on | Players sign in and submit a deck. There is no deck check without a format. |
| Dialog checkbox hint | No check format, off (Unofficial, no category) | Players will be asked for a name only. |
| Dialog checkbox hint | Official draft/sealed | Players will be asked for a name only. Draft and sealed decks are built after joining, so they aren't collected here. |
| Dialog checkbox hint | Official draft/sealed, requirement already on | Players sign in and submit a deck. Draft and sealed decks are built after joining, so untick this to let them join with a name. |
| Dialog error `category_no_decklists` | | Draft and sealed events don't collect decklists at join. |
| Join form, under "Decklist" | No check format | No deck check for this event. Your list goes to the host as it is. |
| Photo tab button while saving | No check format | Saving… |
| Submission editor intro | Unchecked | Tap a card's name to swap it, or use − and + to change how many. Your current decklist stays until you resubmit. |
| Submission editor button | Unchecked | Resubmit (saving: "Saving…") |
| Host edit intro | No check format | Tap a card's name to swap it, or use − and + to change how many. Saving replaces the list on record for {player}. |
| Roster dot title | `null` | Not checked |
| Settings warning | No format → a format with a check | {n} decklist(s) were handed in without a deck check. Changing the format won't check them. Use Re-check all decklists on the Participants tab. |

Change A's rows that stop applying: "Pick a format above to require a decklist." and "Set a format
in the Settings tab to require a decklist." (those events can now require one), "This category
has no deck check." (replaced by the draft/sealed row) and the `format_required` error string.

## 8. Edge cases

- **Requirement turned on after players joined by name:** signed-in players see "No decklist
  submitted yet" and the existing Change decklist flow; guests see the existing "Talk to your host"
  line, and the host attaches theirs.
- **`Other` → a format with unchecked lists on record, in the dialog:** allowed (A's lock only
  protects verdicts, and there are none). The lists stay unchecked until the host presses Re-check
  all, which appears once the format is saved.
- **`Other` → a format in Settings after lists are in:** Settings shows the new warning; Re-check
  all appears once the format is saved and gives every list a verdict.
- **A format → `Other` in Settings after checked lists are in:** the old verdicts stay. Each list
  keeps its green or red dot, and its PDF keeps the legal/illegal seal from the old format, until
  that list is edited (by the player or the host), which saves it with no verdict. Re-check all is
  hidden on an `Other` event and its action refuses, so nothing clears them in bulk. Settings
  warns before the save ("the legality badges will be stale"), as #257 ruled: warn only.
- **Requirement on, then the event moves to an official draft category in Settings:** the plan
  forces it off and the preview says "Decklists no longer required", as today.
- **Two Settings tabs (A §7):** a stale Settings save that writes `Other` with the requirement on
  is now a valid state for an Unofficial event: players hand in lists without a check instead of
  being bounced.
- **A list under 40 main cards:** the PDF service refuses it with its own message, which the button
  shows. Same as a host-attached list on a no-format event today.

## 9. Out of scope

- Guest decklists.
- Decklists at draft and sealed events.
- Clearing or re-running verdicts on a format change.
- House-format rules (custom deck sizes or ban lists).
- Flagging cards the catalog does not know on a no-check list.
- `attachDeckToParticipantAction` (the private-deck fix owns it).

## 10. Tests (written first)

**`utils/tournament/__tests__/categoryDefaults.test.ts`.** `canRequireDecklists`: any real format
with any category → true; `Unofficial` + `Other` → true; `null` + `null` → true; `Booster Draft`,
`Sealed Deck - 2 Player`, `Closed Deck - 2 Player` with `Other` → false; `Sealed Deck` with the
legacy string `"Sealed"` → false.

**`utils/tournament/__tests__/eventType.test.ts`.** Keep both existing invariant tests as they
are. Add: Unofficial `T2` with the requirement on → Unofficial with `unofficialFormat: "Other"` →
`require_decklists` absent from the plan (stays on); Unofficial `Other` with the requirement on →
`Booster Draft` → forced off. `staleDecklistWarning`: no lists or no change → null; from `T2` →
today's text; from `null` or `Other` to `T2` → the new text, singular and plural; `null` → `Other`
→ null.

**`utils/tournament/__tests__/joinSetup.test.ts`.** Replace the A-only hint rows with §7's rows;
`canRequire` true for Unofficial `Other` and for no category, false for official draft;
`canToggle` false for a draft event with the requirement off, true with it on (and the untick
hint), true wherever a list can be required.

**`lib/tournament/__tests__/deckSubmission.test.ts`.** `null` format: `checkDeck` never called,
`isLegal: null`, `issues: []`, `hasUnresolvedCards: false`, snapshot rows as read; a stranger is
still refused a private deck with `null`, and its cards are never read; the owner's private deck
is snapshotted with `null`.

**`lib/tournament/__tests__/submissionPdf.test.ts`.** Existing calls gain a card list. Add: no
format with 100 main → `type_2` and `show_alignment: true`; no format with 50 main and 12 reserve
→ `type_2`; no format with 50/10 → `type_1`; `"Booster Draft"` → treated as no format.

**`app/join/__tests__/actions.test.ts`.**

- Replace "format Other + require_decklists -> decklist_required": with `deck_format: "Draft"` and
  a deck, the builder is called with `(admin, "d1", "u1", null)` (the signed-in player as
  requester) and the RPC gets the builder's snapshot, `p_is_legal: null`, `p_issues: null`.
- No format, no deck → still `decklist_required`.
- `updateMySubmissionAction` on a no-format event: saved, `checkSnapshotCards` never called,
  `p_is_legal: null`, `p_issues: null`.
- The guest test ("an event that asks for a decklist takes no guests") stays.

**`app/tracker/tournaments/__tests__/joinHostActions.test.ts`.**

- `updateJoinSettingsAction`: the three refusal tests at lines 156-189 (stored `Other`, stored
  `null`, stored `"Sealed"`, each with no category) flip to accepted. New refusals: `Booster
  Draft` + `Other` → `category_no_decklists`, no update; `Sealed Deck` + `"Sealed"` → refused;
  `Unofficial` + `Other` → accepted; no row → `not_found`, no update. "Turning off skips the
  lookup" and "never writes deck_format" stay.
- `setUnofficialFormatAction`: the `T2` → `Other` test from A now expects
  `{ deck_format: "Other" }` only and `requireDecklists: true`.
- `recheckAllSubmissionsAction` and `attachDeckToParticipantAction` tests unchanged.

## 11. Owed browser checks

Not run: each creates events, participants, decks and submissions in production. Whoever runs
them uses one throwaway Unofficial event and one throwaway Booster Draft event, deletes both from
the tracker list afterwards (that removes their participants, submissions and attach rows by
cascade), and deletes any deck the photo path saved from the test account's My Decks. Phone width,
light and dark:

1. Unofficial `Other` event, require on: the dialog hint reads "Players sign in and submit a deck.
   There is no deck check without a format."
2. Join from a phone with a private deck: the join form shows the no-check line; the player is in
   with no badge.
3. Join with a second account through the photo tab: the button reads "Saving…", not "Checking…".
4. As a player: Edit cards (button "Resubmit") and Use a different deck.
5. As host: grey dots titled "Not checked", no Re-check button, open a list and its edit intro,
   print the PDF of a list over 70 main cards (Type 2 sheet, no seal).
6. Signed out on the join page: sent to sign in, no guest join.
7. On the Booster Draft event: the checkbox stays disabled with the draft/sealed hint.
8. Switch the Unofficial event to `T2` in Settings: the new warning shows before saving; after
   saving, Re-check all appears and gives each list a dot.
