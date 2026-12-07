# Judge invites: a link, and optionally email

**Date:** 2026-12-06
**Status:** Design, for adversary review. Nothing built.
**Branch:** `feat/judge-invites`
**Builds on:** [2026-12-05-tournament-judges-design.md](2026-12-05-tournament-judges-design.md) (#815, migration 136 live)

## 1. Problem

Tim asked: "can we also allow inviting judge by email and/or invite link?"

Today a host adds a judge by site username only. In production on 2026-12-06, 300 of 523 accounts have no username
(223 have one), so a host can't add most accounts. The "Judge link" in the Judges panel
(`/tracker/tournaments/{id}/judge`) works only for someone who has already been added.

## 2. Recommendation

- **Build the invite link (Part A).** It fixes Tim's problem by itself: anyone the host sends it to can join, with or
  without a username, and it sends no mail.
- **Hold email invites (Part B) until Tim decides.** They are fully specified below, so they can be built as a second
  PR. They cost much more than the link for one gain: an invite that only works for one address. Here is the cost:
  - **A new mail surface.** Any signed-in account can create a tournament (the RLS policy `host_can_access_tournaments`
    is FOR ALL with check `auth.uid() = host_id`). A tournament name is free text with no length limit in the
    database, so every account could send mail from our domain with up to 80 characters of its own text in it.
  - **Probably a shared mail quota.** Supabase auth mail (sign-up confirmations, password resets) goes out through
    Resend SMTP. That is most likely the same Resend account `sendEmail` uses (open question 2). The only quota on
    record is the comment in `app/forge/lib/missives.ts`: "Resend free tier: 100/day". If judge invites use it up,
    sign-up confirmations stop.
  - **More states for the host to read.** Pending rows, cancelling, re-sending, daily limits, and an address that
    has to match exactly.
  - **About twice the tests.** That includes proving that no response depends on whether an account exists.

  In a host's hands, the link does most of what email does. They paste it into the email or text they were going
  to send anyway.

## 3. What production says (read-only, 2026-12-06)

| Question | Finding |
|---|---|
| Accounts, and accounts without a username | 523 accounts, all with a profile row. 223 have a username, 300 don't. |
| Unconfirmed emails | 43, all email-and-password accounts. **None has ever signed in.** With "Confirm email" on, they can't sign in until they confirm. |
| Google and Discord accounts | 275 Google and 50 Discord identities. Every one reports `email_verified = true`, and none has a null `email_confirmed_at`. |
| Duplicate emails ignoring case | 0 groups. |
| Stored emails with capitals | 0 (Supabase lowercases them). |
| Pending email changes | 0. |
| Can sign-in and sign-up return to a page? | Yes. `/sign-in?redirectTo=` and `/sign-up?redirectTo=` carry it through password sign-in, Google and Discord (`OAuthSignInButtons` → `/auth/callback?redirect_to=`) and the sign-up confirmation email. For the email, `signUpRedirectData` stores the path on the new account and `callbackDestination` reads it back, because the dashboard template has its own fixed `redirect_to`. Each value passes `safeRedirectPath`. |
| How the repo sends mail | `utils/email.ts` `sendEmail` calls the Resend REST API. From: `Land of Redemption <hello@landofredemption.com>`. Reply-to: `landofredemption@gmail.com`. `wrapEmailInTemplate` provides the dark layout, and its footer names Nationals. The Forge invite (`app/forge/lib/members.ts`) and the poster invite (`app/admin/posts/lib/invites.ts`) both mint `randomBytes(32).toString("base64url")`, store `hashToken` (sha256 hex), and email a path link. |
| Current mail volume | Low. In the last 30 days: 0 Forge announcements (the largest ever went to 18 people), 0 Forge email invites, 1 poster email invite, and 17 `user_confirmation_requested` in the auth log. The auth log can't measure password-reset mail, though. 280 `user_recovery_requested` entries come from 1 or 2 accounts a day, with up to 101 on 2026-11-21. That matches agent sessions minted through `admin/generate_link` (the `verify` skill), which sends no mail. |
| Resend plan, quota, click tracking | **Not visible from here.** No Resend dashboard or API key access. See §12. |
| Hosts | 36 accounts have ever hosted; 15 have hosted in the last 90 days (52 events). The longest event name is 80 characters, and none contains anything like a URL. |
| Judges today | 1 `tournament_judges` row, accepted. |

## 4. Scope

**In scope:**
- One secret invite link per event. The host creates it, resets it or turns it off.
- Email invites bound to one address (Part B, if Tim wants them).

**Not changing** (decision 3 of the brief):
- what a judge can see or do;
- the judge page;
- the username path. The exceptions are the small edits in §6.3: removal now blocks the link, and a re-add clears
  that block.

**Non-goals:**
- one link for every category of an event;
- notifying the host when someone joins;
- an access log;
- telling a judge which host invited them.

## 5. Decisions

| Question | Ruling | Why |
|---|---|---|
| How many links | At most one per event. None exists until the host presses Create. | The brief's decision. A link nobody asked for is a link nobody watches. |
| Token | 32 random bytes as base64url (43 characters), from `crypto.randomBytes`. | Same as the Forge and poster invites. Guessing it is out of reach, so lookups need no rate limit. |
| Where the token travels | In the URL **fragment**: `https://landofredemption.com/invite/judge#<token>`. It reaches the server only in a server action's POST body. | Browsers never send a fragment in a request or a `Referer`. A path token, as the Forge invites use, would land in Vercel's request logs, in Analytics (`usePathname`), in the sign-in URL (`?redirectTo=`) and in a new account's `signup_redirect_to` metadata (§6.1). |
| Link token storage | `token` (raw) and `token_hash` (sha256 hex) in a default-deny table. | The raw token lets the host copy the link again from any device. A hash alone would allow showing it once and never again. The token guards only rows in this same database, so anyone who can read the table can already read the lists, and hashing it protects nothing. Lookups filter on `token_hash`, so the raw token never appears in a PostgREST URL or in Supabase's API logs. |
| Email invite token storage | `token_hash` only. | Nobody needs the raw token after the email goes out. Same as the Forge and poster invites. |
| Does the link die when the event ends? | Yes. `has_ended` is checked each time the link is opened, so it works again if the host restarts the event. Judges who already joined keep access, as today. | That bounds how long a bearer link to every list can circulate. After the end, a late judge is a deliberate choice, and adding them by username (or email) still works. |
| A removed judge opens the link again | Refused: "The host removed you from this event's judges." A host removal writes a row to `tournament_judge_blocks`. Adding the person again by username, or their accepting an email invite, clears it. Leaving on one's own ("Stop judging") writes no block. | A link shared by 20 judges can't be reset every time one is removed. The table is a copy of `tournament_join_blocks` (084), which does the same for players. |
| A joiner without a username | Asked to choose one on the confirm screen, using the existing `UsernameModal`, before "Become a judge". Email invites don't ask (§7.8). | A bearer link can be forwarded. Without a username the host would see a row of "Account without a username" entries and couldn't tell a stranger from their own judge. |
| A player opens the link or an email invite | Refused. They're told to ask the host to add them by username, so the host's "Add anyway" warning stays the only way in for a playing judge. If they have no username, the screen offers the username prompt. | The brief's decision. For email, the host couldn't be warned without saying whether the address has an account. |
| The cap of 20 | Judges plus pending email invites, per event. The link takes no slot. Checked when an invite is sent and when the link is accepted. | An email invite reserves a slot, so accepting it can't overflow the cap. |
| Response on the invite page | The event name, and the event id only once the person is the host or a judge. Never the token, an email, a user id or the host's identity. | |

## 6. Part A: the invite link

### 6.1 Where the token goes, and where it never goes

1. The host presses **Create invite link**. `newJudgeLinkAction` returns the token in its response, which only the
   host sees. The panel shows `{origin}/invite/judge#{token}` with a **Copy link** button.
2. The host sends the link however they like.
3. The person opens it. The browser requests `/invite/judge`, without the fragment. The page's first client effect
   then does three things:
   - it reads `location.hash`;
   - it writes the token to `localStorage["lor.judgeInvite"]`;
   - it removes the fragment with `history.replaceState(null, "", "/invite/judge")`, so it isn't left in the
     address bar or a screenshot.
4. **Signed out:** the page links to `/sign-in?redirectTo=%2Finvite%2Fjudge` and `/sign-up?redirectTo=%2Finvite%2Fjudge`.
   The token stays out of the URL. Every route back from sign-in lands on `/invite/judge` (§3), and the page reads the
   token back from `localStorage`.
5. **Signed in:** the page calls `getJudgeInviteAction(token)` and later `acceptJudgeInviteAction(token)`. The token
   travels in the POST body. Next posts server actions to the page's own URL, `/invite/judge`.

**What never sees the token:**
- Vercel request logs: no path or query carries it.
- Vercel Analytics and Speed Insights: the Next integrations report `usePathname()`, which has no fragment.
- `Referer` headers: browsers never send a fragment in one.
- The sign-in and sign-up URLs, and `signup_redirect_to`: they hold `/invite/judge` only.
- Supabase API logs: lookups filter on `token_hash`. The raw token travels only in insert and update bodies and in the
  host's select response.
- Our own logs: none of these actions logs anything (§11.1 tests it).
- Any judge-visible response: neither the redeem actions nor the existing judge actions return it (§11.1 tests it).

**Where it does go:**
- the host's screen and clipboard;
- the message the host sends;
- the joiner's browser history;
- `localStorage` until the page reaches an end state (§6.5).

**Known gap:** a new account confirmed in another browser loses the token. If the sign-up confirmation link opens in a
different browser from the one that opened the invite (a mail app's built-in browser, say), that browser's
`localStorage` doesn't have it. The page then reads "This invite link is incomplete. Open the link from the message
the host sent you". Opening it again in that browser works, because it is now signed in there.

### 6.2 Data model: `supabase/migrations/138_tournament_judge_links.sql`

```sql
-- 138: Judge invite links and judge removal blocks.
-- Design: docs/superpowers/specs/2026-12-06-judge-invites-design.md
-- Default-deny like tournament_judges (136): service role only, reached through
-- server actions that prove host authority or hold the link's token.

-- One secret invite link per event, made by the host. Anyone signed in who opens it
-- can make themselves a judge of that event, after the checks in the design (§6.4).
-- Reset replaces the token; turning it off deletes the row.
create table public.tournament_judge_links (
  tournament_id uuid primary key references public.tournaments(id) on delete cascade,
  -- Raw, so the host can copy the link again. It guards only rows in this database:
  -- anyone who can read this table can already read the lists.
  token text not null,
  -- sha256 hex of token. Lookups filter on this, so the raw token never rides in a
  -- request URL and never reaches Supabase's API logs.
  token_hash text not null unique,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.tournament_judge_links enable row level security;
revoke all on public.tournament_judge_links from anon, authenticated;

-- Judges the host removed. The invite link refuses them. The host adding them again
-- (by username, or by an email invite they accept) deletes the row. Leaving on one's
-- own writes none. Same shape as tournament_join_blocks (084).
create table public.tournament_judge_blocks (
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (tournament_id, user_id)
);
alter table public.tournament_judge_blocks enable row level security;
revoke all on public.tournament_judge_blocks from anon, authenticated;
-- No policies on either table, on purpose.
```

A judge who joins by link is an ordinary `tournament_judges` row:
- `added_by` is the host who made the link;
- `accepted_at` is set on insert.

`tournamentAccess`, the judge page and the Judging list don't change.

### 6.3 Host-side actions: `app/tracker/tournaments/judge-actions.ts`

Each action starts with `(await tournamentAccess(id))?.role === "host"`. Anyone else gets `not_found` and nothing is
read further. Every argument that is not a string or a UUID gets the refusal, without throwing.

**`listJudgesAction(tournamentId)`** (changed) returns:

```ts
{
  success: boolean;
  error?: string;
  judges: JudgeRow[];
  linkToken: string | null; // the event's link token, or null when there is no link
  eventEnded: boolean;      // tournaments.has_ended
  invites: JudgeInviteRow[]; // Part B; always [] without it
}
```

It makes two more admin reads, each filtered on `tournament_id`:
- `tournament_judge_links` (`token`), with `maybeSingle`;
- `tournaments` (`has_ended`).

Either one failing returns `load_failed`, as the judge reads do now.

**`newJudgeLinkAction(tournamentId)`** (new): `{ success: boolean; error?: "not_found" | "ended" | "failed"; token?: string }`.
- `has_ended`: `ended`, with no write.
- Otherwise it mints a token and upserts `{ tournament_id, token, token_hash, created_by: caller, created_at: now }`
  with `onConflict: "tournament_id"`.

Create and Reset are the same call. After a reset the old token's hash matches no row, so the old link is dead.

**`turnOffJudgeLinkAction(tournamentId)`** (new): `{ success: boolean; error?: string }`. It deletes with
`.eq("tournament_id", tournamentId)`. Having no link is a success.

**`removeJudgeAction`** (changed):
1. It first upserts `{ tournament_id, user_id }` into `tournament_judge_blocks` (`ignoreDuplicates`).
2. Then it deletes the judge row, as today.

The block comes first. If the delete then fails, the person is blocked but still a judge, the host sees "Couldn't
remove. Try again.", and a retry finishes the job. The reverse order could leave a removed judge free to rejoin by
link.

**`addJudgeAction`** (changed): after a successful insert, it deletes `tournament_judge_blocks` where `tournament_id =
T and user_id = profile.id`. If that delete fails, the add still succeeds, and the stale block only keeps that person
from using the link. If Part B is built, the cap count also includes pending email invites (§7.6).

### 6.4 Redeem-side actions: `app/invite/judge/actions.ts` (new, `"use server"`)

These are the only two actions a non-host can call with a token. They export nothing else. The shared helpers live in
the plain server module `lib/tournament/judgeInviteTokens.ts` (`newInviteToken()` → `{ token, hash }`, and
`inviteTokenHash(token)`). That module is not `"use server"` and never re-exported from a `"use server"` file.

```ts
// lib/tournament/judgeInvites.ts (pure; no runtime imports)
export type JudgeInviteState =
  | "ok" | "signed_out" | "dead" | "ended" | "is_host" | "already_judge"
  | "blocked" | "is_player" | "full" | "wrong_email";

export interface JudgeInvitePreview {
  state: JudgeInviteState;
  kind: "link" | "email" | null;  // null for dead and signed_out
  eventName: string | null;       // null for dead and signed_out
  tournamentId: string | null;    // set only for is_host and already_judge
  hasUsername: boolean;           // the caller's own profile; false when signed out
}

export function isInviteToken(v: unknown): v is string; // /^[A-Za-z0-9_-]{43}$/
```

**`getJudgeInviteAction(token)`**: `{ success: boolean; error?: "failed"; invite?: JudgeInvitePreview }`. It writes
nothing. The checks run in this order, and the first that applies decides:

1. `!isInviteToken(token)`: `dead`, with no read.
2. No signed-in user (`auth.getUser()`): `signed_out`, with no read.
3. Admin read of `tournament_judge_links` by `token_hash = sha256(token)`. On a miss, and with Part B built, admin read
   of `tournament_judge_email_invites` by `token_hash`. A miss on both: `dead`.
4. Admin read of `tournaments` (`name, host_id, has_ended`) by the row's `tournament_id`. A miss: `dead`.
5. Email invites only: the caller's `email_confirmed_at` is null, or `lower(user.email) !== invite.email`:
   `wrong_email`.
6. `host_id === caller`: `is_host`, with `tournamentId`.
7. Admin read of `tournament_judges` for `(T, caller)`. A row: `already_judge`, with `tournamentId`.
8. Link only: `has_ended`: `ended`.
9. Link only: admin read of `tournament_judge_blocks` for `(T, caller)`. A row: `blocked`.
10. Admin read of `participants` where `tournament_id = T and user_id = caller`. A row: `is_player`.
11. Link only: admin counts (`head: true`) of `tournament_judges` and, with Part B, `tournament_judge_email_invites`
    for T. A sum of 20 or more: `full`.
12. Otherwise `ok`.

`hasUsername` comes from the caller's own `profiles.username`, read with the user client. Any read error returns
`{ success: false, error: "failed" }`.

**`acceptJudgeInviteAction(token)`**: `{ success: boolean; error?: string; tournamentId?: string }`. It repeats checks
1–12 against fresh reads, then does one of the following.

| State | What it does |
|---|---|
| `ok`, link, the caller has no username | Returns `needs_username` and writes nothing. |
| `ok`, link | Upserts `{ tournament_id: T, user_id: caller, added_by: link.created_by, accepted_at: now }` (`ignoreDuplicates`). |
| `ok`, email | Part B (§7.4). |
| `already_judge` | Stamps the caller's own row, `set accepted_at = now() where tournament_id = T and user_id = caller and accepted_at is null`, the same stamp the judge page makes. With Part B, it also consumes the email invite (§7.4). Then it returns success. |
| `is_host` | Returns success with `tournamentId`, and writes nothing. |
| Any other state | Returns that state as `error`, and writes nothing. |

On success it returns `tournamentId`. The client then goes to `/tracker/tournaments/{tournamentId}/judge`.

**Every write a non-host can cause through the token:**
- their own `tournament_judges` row: insert, or the `accepted_at` stamp;
- with Part B, also the `invited_email` on that row, the deletion of the one invite matched by its hash, and the
  deletion of their own block row in T (§7.4).

Nothing else: no other user's row, and never the link row.

### 6.5 The page: `/invite/judge`

**Files:**
- `app/invite/judge/page.tsx` (server):
  - `dynamic = "force-dynamic"`;
  - metadata title `Judge invite`, `robots: { index: false, follow: false }`;
  - reads `auth.getUser()` and renders `<JudgeInvite signedIn={!!user} />`.
- `app/invite/judge/JudgeInvite.tsx` (client).

The page is outside `/tracker`, so the middleware doesn't send a signed-out visitor away before the fragment can be
read. It sits next to `/invite/[token]` (Forge) and `/invite/poster/[token]`. Next matches the static `judge` segment
ahead of `[token]`, and a Forge token is 43 characters, so the two can't collide.

**Token handling:**
1. A valid fragment wins: it is stored, then stripped.
2. Otherwise the stored value is used.
3. If neither exists, the page shows the incomplete state.

The stored value is removed:
- after a successful accept;
- after any of these answers: `dead`, `ended`, `blocked`, `full`, `is_host`, `already_judge`, `is_player`.

It stays after `ok`, `signed_out`, `wrong_email` and a failed call, so a reload or a trip through sign-in still has
it.

**Layout:** a phone-first column, `max-w-md`, matching the judge page's type. There is a small-caps kicker
`JUDGE INVITE`, then the event name as the H1 (`TournamentName`). The one green button is the page's main action.
Every button is `min-h-11`, with no focus rings.

| State | Title | Body | Actions |
|---|---|---|---|
| Reading the token | – | `Opening the invite…` (muted) | – |
| No token | `This invite link is incomplete` | `Open the link from the message the host sent you. If you copied it, make sure you copied all of it.` | – |
| `signed_out` (from the page, no server call) | `Judge invite` | `Sign in or create an account to open this judge invite. If the invite was emailed to you, use that email address.` | `Sign in` (green) → `/sign-in?redirectTo=%2Finvite%2Fjudge`. `Create an account` (outline) → `/sign-up?redirectTo=%2Finvite%2Fjudge`. |
| `ok`, link, has a username | `{eventName}` | `You're invited to judge this event. Judges see every player's submitted decklist, its deck check result and the PDF. They can't change anything. The host can remove you at any time.` and below it `The host will see your username.` | `Become a judge` (green; `Joining…`). `Not now` (text) → `/`. |
| `ok`, link, no username | `{eventName}` | The same first paragraph, then `Choose a username first, so the host can see who joined.` | `Choose a username` (green) opens `UsernameModal`. On success the button becomes `Become a judge`. |
| `ok`, email | `{eventName}` | The same first paragraph, without the username line. | `Become a judge`, `Not now`. |
| `already_judge` | `{eventName}` | `You're already a judge for this event.` | `Open the judge view` (green). It calls accept (which stamps), then navigates. |
| `is_host` | `{eventName}` | `You're the host of this event, so you already see every list.` | `Open the event` → `/tracker/tournaments/{id}`. |
| `blocked` | `{eventName}` | `The host removed you from this event's judges. Ask them if they want to add you again.` | – |
| `is_player` | `{eventName}` | `You're playing in this event, so this invite can't make you a judge. Ask the host to add you by your username. They'll see a warning and can add you anyway.` With no username, also: `You don't have a username yet.` | With no username: `Choose a username` opens `UsernameModal`. After it succeeds, the line reads `Ask the host to add @{username}.` |
| `full` | `{eventName}` | `This event already has 20 judges. Ask the host if they still need you.` | – |
| `ended` | `{eventName}` | `This event has ended, so its invite link no longer works. Ask the host to add you by username.` (With Part B: `by username or email.`) | – |
| `wrong_email` | `{eventName}` | `This invite was emailed to a different address than the one you're signed in with. Sign in with the address it was sent to.` | `Use another account` (outline). It signs out with the browser client, then goes to `/sign-in?redirectTo=%2Finvite%2Fjudge`. |
| `dead` | `This invite doesn't work anymore` | `It may have been used already, or the host reset or turned off the link. Ask the host for a new one.` | `Your tournaments` → `/tracker/tournaments`. |
| Call failed | `Couldn't open the invite` | `Check your connection and try again.` | `Try again` (outline). |
| Accept failed with no state | (as before) | Adds `Couldn't make you a judge. Try again.` in `text-destructive`. | (as before) |

An accept that comes back with a state (another tab removed them, say) switches the page to that state's row.

**`UsernameModal`** (`app/decklist/my-decks/UsernameModal.tsx`) gets one optional prop, `description?: string`, which
replaces the deck-specific default. This page passes `Judges and hosts see your username. It also shows on any deck
you make public.` The default stays unchanged for every existing caller.

### 6.6 Judges panel (`components/tournament/JudgesPanel.tsx`)

```
Judges
<description, unchanged>

[ Their site username          ] [ Add judge ]

@alice     Also playing                       Remove
@bob       Hasn't opened the link yet         Remove

Judge link                                    [ Copy link ]
/tracker/tournaments/…/judge
Send this link to judges you add by username. The event shows up in their Judging list once they open it.

Invite link                                   [ Copy link ]
https://landofredemption.com/invite/judge#k3J…
Anyone signed in who opens this link can make themselves a judge, so send it only to people you want judging.
They choose a username if they don't have one, so you can see who joined. It stops working when the event ends.
Reset link    Turn off

Players who joined with an account are detected as playing. Players who joined without an account, or whose
names you typed in, are not.
```

| Element | Copy |
|---|---|
| `user_not_found` (changed) | `No account has the username "{input}". Check the spelling with them. If they don't have a username, send them the invite link below.` |
| Judge link note (changed: "your judges" becomes "judges you add by username") | `Send this link to judges you add by username. The event shows up in their Judging list once they open it.` |
| Invite link label | `Invite link` |
| Invite link explanation (shown whether or not a link exists) | `Anyone signed in who opens this link can make themselves a judge, so send it only to people you want judging. They choose a username if they don't have one, so you can see who joined. It stops working when the event ends.` |
| No link yet | `Create invite link` (outline; `Creating…`). On failure: `Couldn't create the link. Try again.` |
| Link exists | The full URL (muted, `truncate`, so it can be selected by hand if the clipboard is refused) and `Copy link` (outline; `Copied` for 2 s). Below them, two text buttons: `Reset link` and `Turn off`. |
| Reset confirm (`ConfirmationDialog`) | Title `Reset the invite link?`. Description `The current link stops working. Judges who already joined keep their access. Send the new link to anyone who hasn't joined yet.` Confirm `Reset link`, cancel `Cancel`. On failure: `Couldn't reset the link. Try again.` |
| Turn off confirm (`ConfirmationDialog`) | Title `Turn off the invite link?`. Description `The link stops working. Judges who already joined keep their access.` Confirm `Turn off`, cancel `Cancel`. On failure: `Couldn't turn off the link. Try again.` |
| `eventEnded` | All link controls are replaced with `The invite link stopped working when the event ended. Add judges by username instead.` (With Part B: `by username or email`.) |

The judge rows are unchanged. A judge who joined by link has a username, so their row shows `@username` like anyone
else's, with no "Hasn't opened the link yet" marker, because they accepted on joining. There is still no confirmation
on Remove. It now also blocks the link for that person, and adding them again by username undoes both.

The screen meant for projecting is the public live page (`/t/[code]`), not the Settings tab, so showing the full URL
here is acceptable. A host who projects their Settings tab would show the link, and a reset fixes that.

### 6.7 Lifecycle

| Moment | Result |
|---|---|
| Host creates the link | The link works for anyone signed in, subject to the checks. |
| Someone opens it signed out | Sign in or sign up, then back to `/invite/judge` with the token from `localStorage`. |
| Someone joins | A judge row with `accepted_at` set. The event is on their Judging list, and they land on the judge view. |
| Host resets the link | The old link is `dead` for everyone who hasn't joined. Joined judges are unaffected. |
| Host turns it off | The same, and there is no link until the host creates one. |
| Event ends | The link answers `ended`. Restarting the event revives it. |
| Host removes a judge | Their access ends as today (§8 of the 12-05 doc), and the link answers `blocked` for them. |
| A judge stops judging | Their row is deleted with no block, so the link works for them again. |
| Event deleted | The link, blocks and judges cascade away. |

## 7. Part B: email invites (specified; recommended to hold)

### 7.1 Data model: `supabase/migrations/139_tournament_judge_email_invites.sql`

```sql
-- 139: Judge invites by email, bound to one address.
-- Design: docs/superpowers/specs/2026-12-06-judge-invites-design.md §7
-- Default-deny like 136 and 138.

create table public.tournament_judge_email_invites (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  -- As the host typed it, trimmed and lowercased. Supabase stores account emails
  -- lowercased (0 of 523 aren't), and acceptance compares lowercase to lowercase.
  email text not null check (email = lower(btrim(email)) and length(email) <= 254),
  -- sha256 hex of the token. The raw token exists only in the email.
  token_hash text not null unique,
  invited_by uuid references auth.users(id) on delete set null,
  sent_at timestamptz not null default now(),
  unique (tournament_id, email)
);
alter table public.tournament_judge_email_invites enable row level security;
revoke all on public.tournament_judge_email_invites from anon, authenticated;

-- The address an accepted email invite went to, so the host's list can name a judge
-- who has no username. It is always the address the host typed.
alter table public.tournament_judges add column invited_email text;

-- One row per invite email sent, for the daily limits. Not tied to an event, so
-- deleting the event doesn't reset a host's count.
create table public.tournament_judge_invite_sends (
  id bigint generated always as identity primary key,
  sender_id uuid not null references auth.users(id) on delete cascade,
  sent_at timestamptz not null default now()
);
create index tournament_judge_invite_sends_sent_at_idx on public.tournament_judge_invite_sends (sent_at);
alter table public.tournament_judge_invite_sends enable row level security;
revoke all on public.tournament_judge_invite_sends from anon, authenticated;
-- No policies on any of these, on purpose.
```

### 7.2 One box for a username or an email

The input placeholder becomes `Username or email` (aria-label `Judge's username or email`), with `inputMode="email"`
left off so the username keyboard stays.

```ts
// lib/tournament/judgeInvites.ts
/** "email" when an @ appears after the first character; a username can't contain one (a leading @ is stripped). */
export function judgeInputKind(input: string): "email" | "username";
/**
 * Trim, lowercase. Null unless it matches
 * /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/ and is ≤ 254 characters.
 * Rejects spaces, commas, semicolons, angle brackets and quotes, so one string can't name two recipients.
 */
export function normalizeJudgeEmail(input: unknown): string | null;
```

Usernames take `addJudgeAction`, unchanged. Emails take `inviteJudgeByEmailAction`.

### 7.3 Host-side actions (in `judge-actions.ts`)

**`inviteJudgeByEmailAction(tournamentId, email)`**: `{ success: boolean; error?: string; invite?: JudgeInviteRow; resent?: boolean }`
with `JudgeInviteRow = { id: string; email: string; sentAt: string }`.

1. Not the host: `not_found`. Nothing is read further, written or sent.
2. `normalizeJudgeEmail` gives null: `invalid_email`.
3. The address equals the caller's own `lower(user.email)`: `is_host`.
4. Admin read of `tournament_judge_email_invites` for `(T, email)`. If one exists, it is a re-send: skip step 5.
5. Admin count of `tournament_judges` for T plus `tournament_judge_email_invites` for T. 20 or more:
   `too_many_judges`.
6. Admin count of `tournament_judge_invite_sends` where `sender_id = caller and sent_at > now − 24 h`. 20 or more:
   `daily_limit`.
7. Admin count of `tournament_judge_invite_sends` where `sent_at > now − 24 h`. 50 or more: `email_paused`.
8. Admin read of `tournaments.name` for T.
9. Mint a token, then upsert the invite `{ tournament_id, email, token_hash, invited_by: caller, sent_at: now }` with
   `onConflict: "tournament_id,email"`. On a re-send, this replaces the hash, so the earlier email's link dies.
10. Insert `{ sender_id: caller }` into `tournament_judge_invite_sends`. Every attempt counts, sent or failed.
11. `sendEmail({ to: email, subject, html })` (§7.7).
    - On failure: delete the invite by `id` and `tournament_id` (the earlier email's link is already dead on a
      re-send), and return `email_failed`.
12. Return `{ success: true, invite, resent }`.

**No account probing.** The action never reads `auth.users`, `profiles` or `participants`, and never calls the auth
admin API. So nothing it does or returns can depend on whether an account has that address, including how long it
takes. The response is the same for an address that belongs to:
- a player;
- an existing judge;
- nobody.

The only addresses it treats specially are the host's own, which the host already knows, and addresses this host
already invited to this event. §11.1 asserts the tables read.

**`cancelJudgeInviteAction(tournamentId, inviteId)`**: `{ success: boolean; error?: string }`. It checks `isUuid`,
then deletes with `.eq("id", inviteId).eq("tournament_id", tournamentId)`. A missing invite counts as success.

**`listJudgesAction`** fills `invites` from an admin read of `tournament_judge_email_invites` (`id, email, sent_at`)
for T, ordered by `sent_at`. `JudgeRow` gains `invitedEmail: string | null` from the new column.

**`addJudgeAction`**: the cap in step 6 counts judges plus pending email invites.

### 7.4 Accepting an email invite

This uses the same page and actions as §6.4, with `kind: "email"`. The differences:

- **Who may accept.** Only a signed-in account whose `email_confirmed_at` is set and whose `lower(email)` equals the
  invite's `email` (check 5, before anything else about the event). This covers an account that already exists and
  one created after the invite was sent. In production no unconfirmed account has ever signed in, and every Google
  and Discord identity is verified (§3), so the confirmed check is a second line of defence.
- **No username needed.** The host typed the address, so the row can show it (§7.8).
- **Not refused for `ended` or `blocked`.** An email invite still works after the event ends: it is bound to the
  address, so it is no wider than adding a username after the end. The host sending it is the host choosing to add
  that person again.
- **No cap check at accept.** The invite already holds a slot.
- **The writes on `ok`:**
  1. Upsert the judge row `{ tournament_id: T, user_id: caller, added_by: invite.invited_by, accepted_at: now,
     invited_email: invite.email }` (`ignoreDuplicates`).
  2. Delete the invite: `.eq("id", invite.id).eq("tournament_id", T)`.
  3. Delete the caller's own block: `.eq("tournament_id", T).eq("user_id", caller)`.
- **On `already_judge`:** the stamp, then `update tournament_judges set invited_email = invite.email where
  tournament_id = T and user_id = caller and invited_email is null`, then the invite delete. The host's pending row
  doesn't linger.
- **Once accepted, the token is `dead` for everyone,** because its row is gone. The person who accepted reaches the
  event from their Judging list.
- **A player** gets `is_player`. The invite stays pending, so the host can cancel it after adding them by username.

### 7.5 Bounding the sending

| Bound | Value | Where |
|---|---|---|
| Invites per event | 20, with judges and pending invites together | step 5 |
| Invite emails per host | 20 in any 24 hours, re-sends included | step 6 |
| Invite emails on the whole site | 50 in any 24 hours | step 7. This leaves at least half of a 100-a-day quota for sign-up confirmations and resets. Tim should set it once the plan is known (§12). |
| Text the host controls | The event name only: HTML-escaped, runs of whitespace collapsed, cut to 80 characters with `…`. The subject is fixed. The host's username, email and any note are left out. | `judgeInviteEmail` |
| Recipients | One address per call. The validator refuses any string that could name two. | §7.2 |
| Who can send | Signed-in hosts only. Sign-up already sits behind Turnstile and email confirmation. | – |

Any account can still put up to 80 characters of its own text in up to 20 emails a day. Mail clients turn a bare
domain in that text into a link. The limits bound this rather than prevent it, and it is the main reason §2
recommends holding Part B.

**Race:** the count-then-send checks in steps 5–7 can be overrun by parallel calls from one host, just as the cap is
in `addJudgeAction`. Only the host can call them, and the overrun is at most the number of calls in flight.

### 7.6 Panel changes for Part B

| Element | Copy |
|---|---|
| Input placeholder | `Username or email` |
| Sent | `Invite emailed to {email}. It only works for an account with that address.` |
| Sent again (`resent`) | `Invite emailed to {email} again. The earlier email's link no longer works.` |
| `invalid_email` | `"{input}" isn't an email address we can send to. Check it and try again.` |
| `is_host` | `That's you. As the host you already see every list.` (the existing copy) |
| `too_many_judges` (changed) | `An event can have up to 20 judges, counting emailed invites. Remove one or cancel an invite to add another.` |
| `daily_limit` | `You've sent 20 invite emails today. Try again tomorrow, or send them the invite link.` |
| `email_paused` | `Invite emails are paused for today. Add them by username, or send them the invite link.` |
| `email_failed` | `Couldn't send the email. Check the address and try again.` |
| `user_not_found` (changed again) | `No account has the username "{input}". Check the spelling with them, or type their email address instead.` |
| Pending invite row | `{email}`, then `Invite emailed {Mon D}` in muted text, then `Cancel` (`Cancelling…`; on failure `Couldn't cancel. Try again.`). |

### 7.7 The email (fixed copy)

- From: the `sendEmail` default, `Land of Redemption <hello@landofredemption.com>`.
- Reply-to: the default, `landofredemption@gmail.com`. The host's address is never exposed.
- Subject: `You're invited to judge an event on Land of Redemption`.

The body goes through `wrapEmailInTemplate`, where `{eventName}` is the escaped, cut name from §7.5 and `{url}` is
`{siteUrl}/invite/judge#{token}`:

```html
<h1 style="font-size:22px;margin:0 0 12px 0;">You're invited to judge an event</h1>
<p>The host of <strong>{eventName}</strong> on Land of Redemption invited you to be a judge.</p>
<p>Judges can see every player's submitted decklist and its deck check result. They can't change anything.</p>
<p style="margin:24px 0;"><a href="{url}"
   style="background:#10b981;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;">Open the invite</a></p>
<p style="color:#71717a;font-size:13px;">This invite only works for an account with this email address. If you
don't have an account yet, sign up with this address. If you weren't expecting this email, you can ignore it.</p>
```

`siteUrl()` is a third local copy of the helper in `members.ts` and `invites.ts`, as those two files do.

**Link scanners:**
- Outlook Safe Links and Gmail's scanner fetch the URL without the fragment, so a scan can't use or consume the
  invite. Accepting also needs a button press.
- **Resend click tracking would rewrite the link through Resend's redirect, fragment included.** It must be off for
  this domain (§12).

### 7.8 What the host's row shows

The case asked about is an account with no username.

| Moment | Row |
|---|---|
| Invite sent, not accepted | `pat@example.com` · `Invite emailed Dec 6` · `Cancel`. This is identical whether or not an account with that address exists, and whether or not it has a username. The host learns nothing about the account. |
| Accepted, account has no username | `pat@example.com` · `Remove`. The label is `invited_email`, the address the host typed, which acceptance proved belongs to the account. The account's own email is never read for the host. |
| Accepted, account has a username | `@pat`, then `pat@example.com` in muted text after it, then `Remove`. |
| Judge added by username or link, no `invited_email` | As today: `@username`, or `Account without a username`. |

A judge never sees an email address:
- The judge page, the Judging list and the invite page show none.
- The redeem actions return none, including the judge's own.

## 8. What stays true

- **A judge sees and does exactly what #815 allows,** however they joined. `tournamentAccess` reads only the judge
  row, which is the same shape whatever the route in.
- **Every new table is default-deny,** reached only through the admin client, after host proof or token proof.
- **The host-only actions don't change.** The #815 regression net still covers them, and the new tests add a judge who
  joined by link as one of its callers (§11.1).
- **`requireHost` stays first** in publish, unpublish and the results toggle.

## 9. Races and known limits

- **Link accepts in parallel can pass the cap together.** Twenty-five people opening the link in the same second
  could take the event a little past 20. The cap is a bound, not a security line.
- **A removal and an accept in the same instant.** An accept that read "no block" just before the host's removal can
  insert after it. The host sees the person back on the next panel load and can remove them again.
- **Player detection** still goes by account, as in #815 §9. A guest or typed-in player isn't detected.
- **A new account confirmed in another browser** loses the token (§6.1). It must open the invite link again.
- **A token in `localStorage`** stays on a shared computer if the person walks away before finishing.
- **`sendEmail` logs Resend's error text on a failed send.** Resend's error bodies don't echo the message, but this
  wasn't tested against Resend.

## 10. Deploy order

Apply **138** (and **139** if Part B ships) **before** the deploy that ships the code.

Run first, the code fails like this:
- `listJudgesAction` returns `load_failed`, so the whole Judges panel shows "Couldn't load judges." That includes the
  username path.
- `/invite/judge` shows "Couldn't open the invite".
- `removeJudgeAction` fails at the block write and removes nothing.

## 11. Files

**New:**
- `supabase/migrations/138_tournament_judge_links.sql`.
- `lib/tournament/judgeInvites.ts`: pure. It holds `JudgeInviteState`, `JudgeInvitePreview`, `JudgeInviteRow`,
  `isInviteToken`, `JUDGE_INVITE_PATH`, `judgeInviteUrl(origin, token)`, and for Part B `judgeInputKind`,
  `normalizeJudgeEmail`, `judgeInviteEmail(eventName, url)` (subject and body) and the limit constants.
- `lib/tournament/judgeInviteTokens.ts`: plain server module. `newInviteToken`, `inviteTokenHash` (built on
  `hashToken` from `app/forge/lib/token.ts`, as the poster invites use it).
- `app/invite/judge/page.tsx`, `JudgeInvite.tsx` and `actions.ts`.
- Tests: `lib/tournament/__tests__/judgeInvites.test.ts`, `app/tracker/tournaments/__tests__/judgeInvites.test.ts`.

**Changed:**
- `app/tracker/tournaments/judge-actions.ts`:
  - `listJudgesAction`;
  - the block lines in `removeJudgeAction` and `addJudgeAction`;
  - new: `newJudgeLinkAction`, `turnOffJudgeLinkAction`, and for Part B `inviteJudgeByEmailAction` and
    `cancelJudgeInviteAction`.
- `lib/tournament/judges.ts`: `JudgeRow.invitedEmail` (Part B).
- `components/tournament/JudgesPanel.tsx`: the invite link block, two copy changes, and for Part B the email branch
  and pending rows.
- `app/decklist/my-decks/UsernameModal.tsx`: the optional `description`.
- `app/tracker/tournaments/__tests__/_fakeSupabase.ts`, in three ways:
  - `user(id, { email, emailConfirmedAt })`;
  - a `gt` filter;
  - the new tables in its default-deny set.

**Part B only:** `supabase/migrations/139_tournament_judge_email_invites.sql`.

**Not touched:**
- `actions.ts`;
- `tournamentAccess`;
- the judge page;
- the host page;
- the middleware;
- the auth pages and actions.

### 11.1 Unit tests (node only; no network, no database)

They use `_fakeSupabase.ts` as #815's tests do. `@/utils/email` is mocked with `vi.mock`, so nothing is sent. A spy
on `console.log`, `console.warn` and `console.error` runs across every test in the file, and the suite fails if any
output contains a token.

**`lib/tournament/__tests__/judgeInvites.test.ts`:**
- `isInviteToken`: accepts 43 base64url characters; refuses 42 or 44 characters, `+`, `/`, `=`, a non-string, and
  a Forge-style path.
- `judgeInviteUrl` puts the token after `#`, never in the path or query.
- Part B:
  - `judgeInputKind`: `@alice` is a username, `alice@x.com` an email.
  - `normalizeJudgeEmail`: trims and lowercases. It refuses `a@b`, `a b@c.com`, `a@b.com,c@d.com`,
    `"x"@y.com`, `<a@b.com>` and 255 characters. It keeps `o'brien@x.com`.
  - `judgeInviteEmail`: escapes `<script>` in the name, collapses whitespace, cuts at 80 characters with `…`, uses a
    fixed subject, and contains the `#` link. No host username or email appears.

**`app/tracker/tournaments/__tests__/judgeInvites.test.ts`, link (Part A):**
- **Host actions:** a non-host or a judge calling `newJudgeLinkAction` or `turnOffJudgeLinkAction` gets `not_found`,
  and nothing is written.
- **Creating:** the host creates a link, and the stored `token_hash` is the sha256 of the returned token.
- **Resetting:** a second call replaces the row (still one row for T), and the old token then answers `dead`.
- **Turning off:** deletes only T's link. A seeded link for T2 stays.
- **After the end:** `newJudgeLinkAction` on an ended event returns `ended` with no write.
- **`listJudgesAction`:** returns `linkToken` and `eventEnded` to the host. A non-host gets `not_found` with no
  `linkToken` in the response.
- **Redeem, no read:**
  - a non-token gets `dead` with no read;
  - a signed-out caller gets `signed_out` with no read.
- **Redeem, refusals with no write:**
  - an unknown token: `dead`;
  - an ended event: `ended`;
  - the host: `is_host` with `tournamentId`;
  - a blocked caller: `blocked`;
  - a participant of T: `is_player`. The seed also has the caller as a participant of T2, which must not count;
  - 19 judges and 1 pending invite: `full`;
  - no username, at accept: `needs_username`.
- **Accept:** inserts exactly one row: T, the caller, `added_by` the link's creator, and `accepted_at` set. A judge of
  T2 who uses T's link becomes a judge of T only.
- **Already a judge:** an unaccepted judge's accept stamps only their own row. The seed has another unaccepted judge
  of T and the caller's unaccepted row in T2, and both stay null. Removing either filter fails the test (to be
  checked by mutation, as in #815).
- **Responses:** a JSON text scan of every redeem response finds no token, no `@` address and no user id. The
  `tournamentId` appears only for `is_host`, `already_judge` and success.
- **Blocks:**
  - `removeJudgeAction` writes a block for (T, user) only;
  - a failed block write removes nothing;
  - `addJudgeAction` clears the block;
  - `leaveJudgingAction` writes none.
- **Regression net:** a judge who joined by link is refused by the same host actions as in #815's net, and is served
  by `getJudgeViewAction` and `getSubmissionAction`.

**Email (Part B):**
- **Refusals before any send:** a non-host gets `not_found`, and nothing is read, written or sent. `invalid_email`,
  and the host's own address in capitals (`is_host`), send nothing.
- **No probing:**
  - an address belonging to a seeded player, one belonging to an existing judge, and one belonging to nobody give
    deep-equal responses (ignoring `id` and `sentAt`), the same writes, and one send each;
  - the set of tables read is exactly `tournament_judges`, `tournament_judge_email_invites`,
    `tournament_judge_invite_sends` and `tournaments`, with no `profiles`, no `participants` and no auth admin call.
- **Re-send:** one row, a new hash, `resent: true`, and the old token is `dead`.
- **The cap:** 19 judges and 1 invite gives `too_many_judges` with no send. A full T2 doesn't affect T.
- **The per-host limit:** 20 sends by this host in the last 24 h (one from another event), plus one 25 h old that
  doesn't count, gives `daily_limit`. Another host can still send.
- **The site limit:** 50 sends in 24 h gives `email_paused`.
- **Failed send:** the invite row is gone and the action returns `email_failed`. The attempt is logged.
- **Accept, refusals:**
  - wrong address: `wrong_email` with no write;
  - an unconfirmed account with the right address: `wrong_email`;
  - a player: `is_player`, with the invite kept.
- **Accept, success:** `Pat@Example.com` against `pat@example.com` succeeds. It writes exactly three things: the
  judge row (with `invited_email`), the delete of that invite (T2's invite to the same address stays), and the
  delete of the caller's block in T (their block in T2 stays). An account with no username succeeds too.
- **Accept, other cases:**
  - already a judge: stamps, sets `invited_email`, and consumes the invite;
  - after acceptance, the token is `dead`;
  - ended or blocked doesn't refuse an email invite;
  - `cancelJudgeInviteAction` deletes only that invite in T.

### 11.2 Browser checks (owed; they write to production, so not run without Tim's OK)

The only database is production. These need two accounts, and for Part B a third mailbox.

1. The host creates the link on a phone, copies it, then resets it. The old link shows "This invite doesn't work
   anymore".
2. The link opened signed out in a fresh browser: sign in with a password and land on the confirm screen; the address
   bar has no `#`. Repeat with Google, then with a new sign-up confirmed in the same browser.
3. An account with no username: the confirm screen asks for one; after setting it, Become a judge lands on the judge
   view, and the host's panel shows `@username`.
4. A participant opens the link: refused, with the username prompt when they have none.
5. The host removes the judge, who opens the link again and sees "The host removed you". Re-adding by username works.
6. The event ends and the link shows `ended`. The panel replaces its link controls.
7. With 20 judges, the link shows `full`.
8. Vercel's request log and the Analytics page view for `/invite/judge` show no token (Tim's dashboard).
9. Safari on a real phone: `replaceState`, the `localStorage` handoff, and the clipboard.
10. Part B:
    - an invite to an address with no account: the email arrives, sign-up with that address accepts, and the row
      reads the address;
    - a second account with another address gets `wrong_email`;
    - re-send kills the first email's link;
    - the daily limit message;
    - the email renders in Gmail and Outlook, and Resend click tracking leaves the link alone.

## 12. Open questions for Tim

1. **Build email invites at all?** §2 recommends the link alone first.
2. **The Resend plan and its daily quota, and whether Supabase's SMTP uses the same Resend account.** The code
   comment assumes the free tier (100 a day). The site cap of 50 should follow from the answer.
3. **Resend click tracking for `landofredemption.com`** must be off for invite mail, or the fragment token passes
   through Resend's redirect. Is it?
4. **The Nationals footer.** `wrapEmailInTemplate`'s footer names Nationals and its dates, and the Forge and poster
   invites already carry it. Keep it on judge invites, or pass a plain footer?

## 13. Decisions Tim can overturn

| # | Decision | Whose | The alternative |
|---|---|---|---|
| 1 | One link per event, created by the host; none until then | brief | Every event has one from the start. That's simpler, but it's a credential nobody asked for. |
| 2 | Token in the fragment, handed through `localStorage` | mine | A path token like the Forge invites (`/invite/judge/<token>`). That's simpler and survives a sign-up confirmed in another browser, but the token lands in request logs, Analytics, the sign-in URL and account metadata. |
| 3 | The raw link token is stored, so the host can copy it again | mine | Hash only, shown once. Losing it then means a reset. |
| 4 | The link dies when the event ends | mine (the brief asked me to decide) | It works until reset or turned off. |
| 5 | A host removal blocks the link for that person | the brief leaned this way | No block, and the panel tells the host to reset the link after a removal. |
| 6 | A link joiner must have a username | mine | Allow none. The host then sees "Account without a username" rows and can't tell who they are. |
| 7 | A player is refused through the link and through email | brief (email: mine) | For email, hold the invite for the host to confirm ("Add anyway"). That tells the host the address belongs to a player in their event. |
| 8 | Email invites never expire, and work after the event ends | mine | Expire after 7 days, like the Forge invites. |
| 9 | Limits: 20 per host and 50 on the site, per 24 hours | mine | Set them from the Resend plan. |
| 10 | Pending email invites count toward the 20 | mine | Count judges only, with the limits as the only bound on sending. |
| 11 | The email carries only the event name, with no host username | brief | Add the host's `@username` so the recipient recognizes the sender. That's more host-chosen text in the mail. |
| 12 | Inviting the same address again re-sends with a new token | mine | A separate Resend button. |
| 13 | One input box for both; an `@` after the first character means an email | brief | Two inputs. |
| 14 | Two links stay in the panel ("Judge link" for judges added by username, "Invite link") | mine (minimal change) | One link. The invite link already handles someone added but not yet accepted (`already_judge` stamps), so the judge link could be dropped. |
