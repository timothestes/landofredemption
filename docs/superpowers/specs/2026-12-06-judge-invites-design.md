# Judge invites: a link, and optionally email

**Date:** 2026-12-06
**Status:** Revised after adversary review (A1–A12, B1–B5), and again after the PR #822 review: a judge who joins
by link sees lists only once the event starts, unless the host lets them in. Part A (the link) is built on this
branch. Part B (email) is specified only and waits for Tim.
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
  - **A new mail surface that is cheap to reach.** Any signed-in account can create a tournament (the RLS policy
    `host_can_access_tournaments` is FOR ALL with check `auth.uid() = host_id`). Sign-up with Google or Discord skips
    Turnstile and arrives already confirmed, so a new sender is one click away. A tournament name is free text with
    no length limit in the database, so every account could send mail from our domain with up to 80 characters of
    its own text in it.
  - **Our sending reputation.** Bounces and spam reports from invite mail count against `landofredemption.com`, the
    same domain that sends sign-up confirmations and password resets.
  - **Probably a shared quota.** Supabase auth mail goes out through Resend SMTP. That is most likely the same Resend
    account `sendEmail` uses (open question 2). The only quota on record is the comment in
    `app/forge/lib/missives.ts`: "Resend free tier: 100/day".
  - **More states and twice the tests.** Pending rows, expiry, re-sending, daily limits, an address that has to match
    exactly, and proof that no response depends on whether an account exists.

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
| Can sign-in and sign-up return to a page? | Yes, through `/sign-in?redirectTo=` and `/sign-up?redirectTo=`: password sign-in, Google and Discord (`OAuthSignInButtons` → `/auth/callback?redirect_to=`), and the sign-up confirmation email (`signUpRedirectData` stores the path on the new account, `callbackDestination` reads it back). Each value passes `safeRedirectPath`. A password reset does not carry it. |
| Can an ended event be reopened? | No. The only code that writes `has_ended: false` is Start (`[id]/page.tsx`), and Start is offered only before the event starts. Ending is final. |
| How the repo sends mail | `utils/email.ts` `sendEmail` calls the Resend REST API. From: `Land of Redemption <hello@landofredemption.com>`. Reply-to: `landofredemption@gmail.com`. `wrapEmailInTemplate` provides the dark layout, and its footer names Nationals. The Forge invite (`app/forge/lib/members.ts`) and the poster invite (`app/admin/posts/lib/invites.ts`) both mint `randomBytes(32).toString("base64url")`, store `hashToken` (sha256 hex), and email a path link. |
| Current mail volume | Low. In the last 30 days: 0 Forge announcements (the largest ever went to 18 people), 0 Forge email invites, 1 poster email invite, and 17 `user_confirmation_requested` in the auth log. The auth log can't measure password-reset mail, though. 280 `user_recovery_requested` entries come from 1 or 2 accounts a day, with up to 101 on 2026-11-21. That matches agent sessions minted through `admin/generate_link` (the `verify` skill), which sends no mail. |
| Resend plan, quota, click tracking | **Not visible from here.** No Resend dashboard or API key access. See §12. |
| Hosts | 36 accounts have ever hosted; 15 have hosted in the last 90 days (52 events). The longest event name is 80 characters, and none contains anything like a URL. |
| Judges today | 1 `tournament_judges` row, accepted. |

## 4. Scope

**In scope:**
- One secret invite link per event. The host creates it, resets it or turns it off (Part A, built here).
- Email invites bound to one address (Part B, specified only).

**Not changing:**
- what a judge can see or do once they have access;
- the judge page's normal view;
- the username path, except for the small edits in §6.3 and §6.4.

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
| Where the token travels | In the URL **fragment**: `https://landofredemption.com/invite/judge#<token>`. It reaches the server only in a server action's POST body. Vercel Analytics and Speed Insights get a `beforeSend` that cuts the fragment from every URL they send. | Browsers never send a fragment in a request or a `Referer`. A path token, as the Forge invites use, would land in Vercel's request logs, in Analytics, in the sign-in URL (`?redirectTo=`) and in a new account's `signup_redirect_to` metadata (§6.1). |
| Link token storage | `token` (raw) and `token_hash` (sha256 hex) in a default-deny table. | The raw token lets the host copy the link again from any device. A hash alone would allow showing it once and never again. The token guards only rows in this same database, so anyone who can read the table can already read the lists, and hashing it protects nothing. Lookups filter on `token_hash`, so the raw token never appears in a PostgREST URL or in Supabase's API logs. |
| Does the link die when the event ends? | Yes, for events the host ends. `has_ended` is checked each time it is opened, and ending is final (§3). An event that is never ended keeps its link until the host resets it or turns it off. Judges who already joined keep access, as today. | That bounds how long a bearer link to every list can circulate, for events the host ends. After the end, a late judge is a deliberate choice, and adding them by username still works. |
| A removed judge opens the link again | Refused: "The host removed you from this event's judges." A host removal writes a row to `tournament_judge_blocks`. Any successful add by username clears it. Leaving on one's own ("Stop judging") writes no block. | A link shared by 20 judges can't be reset every time one is removed. The table copies `tournament_join_blocks` (084), which does the same for players. A block stops that account only; the Remove note tells the host to reset the link if they have it. |
| Marking link joiners | `tournament_judges.via_link` is true for a row the link created. The panel shows `Joined by link`. The host clears it by adding the person by username, or with `Let them see lists now` on their row. | The host needs one fact about a link joiner that the joiner can't edit. A username can be changed or emptied through the API, so it identifies nobody for certain. |
| A joiner without a username | Asked to choose one on the confirm screen, using the existing `UsernameModal`, before "Become a judge". | The host's row has a name to show in the usual case. It is a convenience, not proof of who joined (see the row above). |
| A player opens the link | Refused. They're told to ask the host to add them by username, so the host's "Add anyway" warning stays the only way in for a playing judge. If they have no username, the screen offers the username prompt. | The brief's decision. |
| **What a link joiner can see** (A1, revised after the PR #822 review) | **Lists only once the event has started, and none while they hold a seat in it.** `tournamentAccess` refuses a judge whose row has `via_link` until `has_started`, and refuses one with a `participants` row in the same event before and after the start. The host lets a link judge in sooner with one tap on their row (`Let them see lists now`), or by adding them by username; either clears `via_link` through the same player warning ("Add anyway"). A judge the host chose keeps access before the start and while playing, as in #815. | Lists are handed in as players join, before the start. A seat check alone let a player join by link, read every list during the week, press Stop judging (no block), and register by code before the start, with nothing on the host's panel. Registration closes at the start (§6.3 lists the four places that enforce it), so a link judge who can only read after the start can never read first and register later. |
| The cap of 20 | Per event, counting judges (and pending email invites, with Part B). The link takes no slot. Checked when the link is opened and when it is accepted. | |
| Response on the invite page | The event name, and the event id only once the person is the host or a judge. Never the token, an email, a user id or the host's identity. | |

## 6. Part A: the invite link

### 6.1 Where the token goes, and where it never goes

1. The host presses **Create invite link**. `newJudgeLinkAction` returns the token in its response, which only the
   host sees. The panel shows `{origin}/invite/judge#{token}` with a **Copy link** button.
2. The host sends the link however they like.
3. The person opens it. The browser requests `/invite/judge`, without the fragment. The page's first client effect
   then does three things:
   - it runs `pickInviteToken` (§6.6) on `location.hash` and the stored value;
   - it writes the result to `localStorage["lor.judgeInvite"]` as `{ token, savedAt }`, or removes the key;
   - it removes the fragment with `history.replaceState(null, "", "/invite/judge")`, so it isn't left in the
     address bar or a screenshot.
4. **Signed out:** the page links to `/sign-in?redirectTo=%2Finvite%2Fjudge` and `/sign-up?redirectTo=%2Finvite%2Fjudge`.
   The token stays out of the URL. Every route back from sign-in lands on `/invite/judge` (§3), and the page reads the
   token back from `localStorage`.
5. **Signed in:** the page calls `getJudgeInviteAction(token)` and later `acceptJudgeInviteAction(token)`. The token
   travels in the POST body. Next posts server actions to the page's own URL, `/invite/judge`.

**What never sees the token:**
- Vercel request logs: no path or query carries it.
- Vercel Analytics and Speed Insights. Their hosted scripts send `location.href`: Analytics as the page view's `o`
  field, Speed Insights as each metric's `href` (`metrics[].href`) in a post sent when the tab is hidden or left.
  Both packages hand that URL to `beforeSend` as `event.url`. So a small client wrapper
  (`components/VercelInsights.tsx`) mounts both components with a `beforeSend` that cuts everything from the first
  `#`. The cutter (`withoutFragment` in `lib/analytics/withoutFragment.ts`) is a pure function with tests. The root
  layout swaps its two tags for the wrapper and changes nothing else. That the hosted Speed Insights script posts the
  `beforeSend` result as `href` can't be seen in the package, so browser check 11 confirms it on a Vercel deployment.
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
- `localStorage` for up to 24 hours, or until the page reaches an end state (§6.6).

**Known gap:** a sign-in that ends in another browser loses the token. A mail app's built-in browser shares no storage
with Safari or Chrome, so if a sign-up confirmation link opens there, `localStorage` there doesn't have the token.
The same happens after a password reset, because the reset link doesn't carry `redirectTo`. The page then reads
"This invite link is incomplete. Open the link again from the message the host sent you. You may need to sign in
once more."

### 6.2 Data model: `supabase/migrations/138_tournament_judge_links.sql`

```sql
-- 138: Judge invite links, judge removal blocks, and which judges joined by link.
-- Design: docs/superpowers/specs/2026-12-06-judge-invites-design.md
-- Default-deny like tournament_judges (136): service role only, reached through
-- server actions that prove host authority or hold the link's token.

-- One secret invite link per event, made by the host. Anyone signed in who opens it
-- can make themselves a judge of that event, after the checks in the design (§6.5).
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

-- Judges the host removed. The invite link refuses them. Any successful add by the
-- host deletes the row. Leaving on one's own writes none. Same shape as
-- tournament_join_blocks (084).
create table public.tournament_judge_blocks (
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (tournament_id, user_id)
);
alter table public.tournament_judge_blocks enable row level security;
revoke all on public.tournament_judge_blocks from anon, authenticated;
-- No policies on either table, on purpose.

-- True when the invite link made this row. Such a judge sees lists only once the event
-- has started, and none while they hold a seat in it (tournamentAccess). Registration
-- closes at the start, so nobody can read the lists by link and then register. The host
-- choosing them (by username, or "Let them see lists now") sets it back to false.
alter table public.tournament_judges add column via_link boolean not null default false;
```

A judge who joins by link is an ordinary `tournament_judges` row:
- `added_by` is the host who made the link;
- `accepted_at` is set on insert;
- `via_link` is true.

### 6.3 Access: `lib/tournament/access.ts` (changed)

`tournamentAccess` keeps its signature and its result for everyone except judges who joined by link. It now wraps a
new function in the same plain module:

```ts
export type JudgeRefusal = "playing" | "not_started";
export async function resolveTournamentAccess(
  tournamentId: unknown,
): Promise<{ access: TournamentAccess | null; refused: JudgeRefusal | null }>;
```

The host branch is unchanged. The judge branch reads `user_id, accepted_at, via_link`:
- `via_link` false (the host chose them): access, as today, before the start and while playing.
- `via_link` true: two more admin reads in parallel, `participants` where `tournament_id = T and user_id = caller`
  (limit 1), and `tournaments.has_started` where `id = T`.
  - A seat: `{ access: null, refused: "playing" }`, before the start and after it. A seat is checked first because
    it refuses for good, where the start only makes them wait.
  - No seat and `has_started` not true: `{ access: null, refused: "not_started" }`.
  - A read error, or no event row: no access, as with every other read error.

Every caller of `tournamentAccess` therefore refuses a link judge before the start and while they play: the judge
page, `getSubmissionAction`, and the host-only checks (which refused judges already).

**Why the start gate closes the read-then-register path.** Lists are handed in as players join, before the start.
With only a seat check, a player could join by link, read every list during the week, press Stop judging (which
writes no block), and register by code before the start; the host's panel would show nothing. With the start gate a
link judge reads nothing before the start, and after the start nobody can register. Registration closing at the
start was checked in the code and in production (read-only, 2026-12-06):
1. `submitToTournament` (`app/join/actions.ts:196`) returns `started` once `has_started`. Joining and resubmitting
   both go through it; `updateMySubmissionAction` (:376) and guest join (:280) refuse the same way.
2. `tournament_qr_join` (084, the only definition in the repo) locks the tournament row and returns `started` when
   `has_started`. Production's body matches (`pg_proc`); so does `tournament_guest_join`'s.
3. The resubmit action is `submitToTournament(..., resubmit = true)`, so (1) refuses it.
4. Only Start writes `has_started`, and only `true` (`app/tracker/tournaments/[id]/page.tsx:603`). The settings form
   writes only its six editable keys and the event-type plan, neither of which carries `has_started`. No migration,
   function or trigger in production writes it false or null.

Two more facts it relies on, both from production's policies: only the host can write `participants`
(`host_can_access_participants`), so a link judge can't insert their own seat around the join actions; and only the
host can update `tournaments` (`host_can_access_tournaments`). A host who set `has_started` back to false through the
API could reopen registration; that is the host acting on their own event (§9).

**What that person sees while refused:**
- **Judge page, before the start:** `getJudgeViewAction` returns `{ success: false, error: "not_started" }`. The
  page shows title `Lists open when the event starts` and body `You joined this event's judges with the invite link,
  so you'll see its decklists once the host starts it. The host can let you in sooner from their Judges panel.`, with
  `Check again` and `Back to tournaments`. The page already re-reads when the tab comes back into view.
- **Judge page, while playing:** `{ success: false, error: "playing" }`. Title `You're playing in this event`, body
  `You joined this event's judges with the invite link and then joined it as a player, so you can't see its
  decklists. If you should be judging it too, ask the host to add you by your username.`, with `Back to
  tournaments`. Like `not_found`, both replace any view on screen at the next load.
- **Judging list:** before the start the event is listed, and its status chip reads `Lists open at the start`
  (`JudgingEvent.listsAtStart`, true only for a link row in an event that hasn't started). With a seat it is left
  off: `listJudgingAction` reads `via_link` with the rows, then `participants` where `user_id = caller` and
  `tournament_id` is in the link rows' events, and drops those events. It comes back once the host lets them in.
- **Host's row** (§6.7): `Joined by link`, then `Sees lists once the event starts` before the start, or amber
  `Playing, so they can't see lists` with a seat. Both rows carry `Let them see lists now`.

### 6.4 Host-side actions: `app/tracker/tournaments/judge-actions.ts`

Each action starts with `(await tournamentAccess(id))?.role === "host"`. Anyone else, including a judge, gets
`not_found` and nothing is read further. Every argument that is not a string or a UUID gets the refusal, without
throwing.

**`listJudgesAction(tournamentId)`** (changed) returns:

```ts
{
  success: boolean; error?: string; judges: JudgeRow[];
  linkToken: string | null; eventStarted: boolean; eventEnded: boolean;
}
```

- It reads the link (`tournament_judge_links.token`, `maybeSingle`) and `tournaments.has_started, has_ended`
  **before** the zero-judges early return, so an event with a link and no judges still shows its link.
- `JudgeRow` gains `viaLink: boolean`.
- Any read failing returns `load_failed`, with `linkToken: null`, `eventStarted: false` and `eventEnded: false`.

**`letJudgeInAction(tournamentId, userId, options?: { allowPlayer?: boolean })`** (new):
`{ success: boolean; error?: string; judge?: JudgeRow }`. The row's `Let them see lists now`.
- It works by the row's user id, so it also works for a link judge with no username.
- It reads the judge row for (T, user), their seat in T, and their username. No row: `not_found`.
- `via_link` true: the same step as adding them by username. A player without `allowPlayer` gets `is_player` with
  nothing written; otherwise `set via_link = false where tournament_id = T and user_id = X` (failure: `failed`), then
  their block is cleared.
- `via_link` already false: success, nothing written.
- It returns the row with `viaLink: false`, so the panel replaces it in place.
- Errors: `not_found`, `is_player`, `failed`. A judge, the link judge themselves, or a stranger gets `not_found`, as
  with every host action.

`addJudgeAction` and `letJudgeInAction` share one private helper for the "clear the link mark after the player
warning" step.

**`newJudgeLinkAction(tournamentId)`** (new): `{ success: boolean; error?: string; token?: string }`.
- `has_ended`: `ended`, with no write.
- Otherwise it mints a token and upserts `{ tournament_id, token, token_hash, created_by: caller, created_at: now }`
  with `onConflict: "tournament_id"`.

Create and Reset are the same call. After a reset the old token's hash matches no row, so the old link is dead.
Blocks are per account, so a reset doesn't lift them.

**`turnOffJudgeLinkAction(tournamentId)`** (new): `{ success: boolean; error?: string }`. It deletes with
`.eq("tournament_id", tournamentId)`. Having no link is a success.

**`removeJudgeAction`** (changed):
1. It first upserts `{ tournament_id, user_id }` into `tournament_judge_blocks` (`ignoreDuplicates`).
2. Then it deletes the judge row, as today.

The block comes first. If the delete then fails, the person is blocked but still a judge, the host sees "Couldn't
remove. Try again.", and a retry finishes the job. The reverse order could leave a removed judge free to rejoin by
link.

**`addJudgeAction`** (changed):
- **Already a judge (A1):**
  - with `via_link` true and playing in the event, and no `allowPlayer`: `is_player`, with nothing written;
  - with `via_link` true otherwise: update the row, `set via_link = false where tournament_id = T and user_id = X`,
    so the host has now chosen them by name. A failed update returns `failed`;
  - then, as for every success, clear the block.
- **Every successful add (A4)** ends by deleting `tournament_judge_blocks` where `tournament_id = T and user_id = X`.
  If that delete fails, the add still succeeds, and the stale block only keeps that person from using the link.
- The returned `judge` carries `viaLink: false`.

### 6.5 Redeem-side actions: `app/invite/judge/actions.ts` (new, `"use server"`)

These are the only two actions a non-host can call with a token. They export nothing else. The token helpers live in
the plain server module `lib/tournament/judgeInviteTokens.ts` (`newInviteToken()` → `{ token, hash }`, and
`inviteTokenHash(token)`, both built on `hashToken` from `app/forge/lib/token.ts`, as the poster invites use it). It
is not `"use server"` and is never re-exported from a `"use server"` file.

```ts
// lib/tournament/judgeInvites.ts (pure; no runtime imports)
export type JudgeInviteState =
  | "ok" | "signed_out" | "dead" | "ended" | "is_host" | "already_judge"
  | "blocked" | "is_player" | "full";

export interface JudgeInvitePreview {
  state: JudgeInviteState;
  eventName: string | null;    // null for dead and signed_out
  tournamentId: string | null; // set only for is_host and already_judge
  hasUsername: boolean;        // the caller's own profile; false when signed out
  eventStarted: boolean;       // false for dead and signed_out
}

export function isInviteToken(v: unknown): v is string; // /^[A-Za-z0-9_-]{43}$/
```

Both actions run the same resolution. The first check that applies decides:

1. `!isInviteToken(token)`: `dead`, with no read.
2. No signed-in user (`auth.getUser()`): `signed_out`, with no read.
3. Admin read of `tournament_judge_links` by `token_hash = sha256(token)`. A miss: `dead`.
4. Admin read of `tournaments` (`name, host_id, has_started, has_ended`) by the link's `tournament_id`. A miss:
   `dead`.
5. `host_id === caller`: `is_host`.
6. Then, in parallel:
   - the caller's `tournament_judges` row for T;
   - their block for T;
   - their `participants` row for T;
   - the count of T's judges;
   - their own `profiles.username`, read with the user client.

   They are judged in this order:
   - a judge row: `already_judge`;
   - `has_ended`: `ended`;
   - a block: `blocked`;
   - a participants row: `is_player`;
   - 20 or more judges: `full`;
   - otherwise `ok`.
7. Any read error: `{ success: false, error: "failed" }`.

**`getJudgeInviteAction(token)`**: `{ success: boolean; error?: string; invite?: JudgeInvitePreview }`. It writes
nothing.

**`acceptJudgeInviteAction(token)`**: `{ success: boolean; error?: string; tournamentId?: string }`. It repeats the
resolution against fresh reads, then does one of the following.

| State | What it does |
|---|---|
| `ok`, the caller has no username | Returns `needs_username` and writes nothing. |
| `ok` | Upserts `{ tournament_id: T, user_id: caller, added_by: link.created_by, accepted_at: now, via_link: true }` with `ignoreDuplicates`. A row the host added a moment earlier wins, and keeps `via_link` false. |
| `already_judge` | Stamps the caller's own row, `set accepted_at = now() where tournament_id = T and user_id = caller and accepted_at is null`, the same stamp the judge page makes. Then returns success. |
| Any other state | Returns that state as `error`, and writes nothing. That includes `is_host`. |

On success it returns `tournamentId`. The client then goes to `/tracker/tournaments/{tournamentId}/judge`.

**Every write a non-host can cause through the token:** their own `tournament_judges` row, either the insert or the
`accepted_at` stamp. Nothing else: no other user's row, never the link row, never a block.

### 6.6 The page: `/invite/judge`

**Files:**
- `app/invite/judge/page.tsx` (server):
  - `dynamic = "force-dynamic"`;
  - metadata title `Judge invite`, `robots: { index: false, follow: false }`;
  - reads `auth.getUser()` and renders `<JudgeInvite signedIn={!!user} />`.
- `app/invite/judge/JudgeInvite.tsx` (client).

The page is outside `/tracker`, so the middleware doesn't send a signed-out visitor away before the fragment can be
read. It sits next to `/invite/[token]` (Forge) and `/invite/poster/[token]`. Next matches the static `judge` segment
ahead of `[token]`.

**Which token the page uses** comes from a pure function with node tests:

```ts
export const INVITE_STORAGE_KEY = "lor.judgeInvite";
export const STORED_INVITE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** `store`: the value to write under INVITE_STORAGE_KEY, or null to remove the key. */
export function pickInviteToken(
  hash: string,
  storedRaw: string | null,
  now: number,
): { token: string | null; store: string | null };
```

1. **A fragment is present** (anything after `#`). It alone decides:
   - valid: that token, stored as `{ token, savedAt: now }`;
   - invalid: no token, storage cleared, and the incomplete state. An older stored token is never used in its place.
2. **No fragment:** the stored value, if it parses as `{ token, savedAt }` with a valid token and `0 ≤ now − savedAt ≤
   24 h`. Otherwise no token, and storage cleared.

The stored token is also removed:
- after a successful accept;
- on `Not now`;
- after any of these answers: `dead`, `ended`, `blocked`, `full`, `is_host`, `is_player`.

It stays after `ok`, `already_judge`, `signed_out` (a session that lapsed after the page loaded) and a failed call,
so a reload or a trip through sign-in still has it.

**Deadlines.** Each server call gets 15 seconds, after which it counts as failed. A dropped call therefore lands in
the failure rows below rather than leaving a button disabled forever. This follows the existing note about the
router dropping server actions.

**Layout:**
- a phone-first column, `max-w-md`, matching the judge page's type;
- a small-caps kicker, `JUDGE INVITE`, then the event name as the H1 (`TournamentName`);
- the page's main action is its one green button;
- every button is `min-h-11`, with no focus rings.

| State | Title | Body | Actions |
|---|---|---|---|
| Reading the token, or waiting on the server | – | `Opening the invite…` (muted) | – |
| No token, or an invalid fragment | `This invite link is incomplete` | `Open the link again from the message the host sent you. You may need to sign in once more. If you copied the link, make sure you copied all of it.` | – |
| `signed_out` (from the page, no server call) | `Judge invite` | `Sign in or create an account to open this judge invite.` | `Sign in` (green) → `/sign-in?redirectTo=%2Finvite%2Fjudge`. `Create an account` (outline) → `/sign-up?redirectTo=%2Finvite%2Fjudge`. |
| `ok`, has a username | `{eventName}` | `You're invited to judge this event. Judges see every player's submitted decklist, its deck check result and the PDF. They can't change anything. The host can remove you at any time.` Before the start, then `You'll see the lists once the event starts, unless the host lets you in sooner.` Below them, `The host will see your username.` | `Become a judge` (green; `Joining…`). `Not now` (text): clears the stored token and goes to `/`. Before the start, accepting lands on the judge page's waiting state (§6.3). |
| `ok`, no username | `{eventName}` | The same paragraphs, then `Choose a username first, so the host can see who joined.` | `Choose a username` (green) opens `UsernameModal`. On success the button becomes `Become a judge`. `Not now`. |
| `already_judge` | `{eventName}` | `You're already a judge for this event.` | `Open the judge view` (green). It calls accept (which stamps), then navigates. |
| `is_host` | `{eventName}` | `You're the host of this event, so you already see every list.` | `Open the event` → `/tracker/tournaments/{id}`. |
| `blocked` | `{eventName}` | `The host removed you from this event's judges. Ask them if they want to add you again.` | – |
| `is_player` | `{eventName}` | `You're playing in this event, so this invite can't make you a judge. Ask the host to add you by your username. They'll see a warning and can add you anyway.` With no username, also: `You don't have a username yet.` | With no username: `Choose a username` opens `UsernameModal`. After it succeeds, the line reads `Ask the host to add @{username}.` |
| `full` | `{eventName}` | `This event already has 20 judges. Ask the host if they still need you.` | – |
| `ended` | `{eventName}` | `This event has ended, so its invite link no longer works. Ask the host to add you by username.` | – |
| `dead` | `This invite doesn't work anymore` | `The host may have reset or turned off the link. Ask them for a new one.` | `Your tournaments` → `/tracker/tournaments`. |
| Call failed or timed out | `Couldn't open the invite` | `Check your connection and try again.` | `Try again` (outline). |
| Accept failed with no state, or timed out | (as before) | Adds `Couldn't make you a judge. Try again.` in `text-destructive`. | (as before) |

An accept that comes back with a state (another tab removed them, or the host ended the event) switches the page to
that state's row.

**`UsernameModal`** (`app/decklist/my-decks/UsernameModal.tsx`) gets one optional prop, `description?: string`, which
replaces the deck-specific default. This page passes `Judges and hosts see your username. It also shows on any deck
you make public.` The default is unchanged for every existing caller.

### 6.7 Judges panel (`components/tournament/JudgesPanel.tsx`)

```
Judges
<description, unchanged>

[ Their site username          ] [ Add judge ]

@alice     Also playing                                              Remove
@bob       Hasn't opened the link yet                                Remove
@carol     Joined by link · Sees lists once the event starts
                                          Let them see lists now     Remove
@dave      Joined by link · Playing, so they can't see lists
                                          Let them see lists now     Remove
Once you let someone in, they keep access if they register to play.

Judge page link, only works for judges you've added
/tracker/tournaments/…/judge                  [ Copy link ]
The event shows up in their Judging list once they open it.

Invite link, anyone with it can join
https://landofredemption.com/invite/judge#k3J…  [ Copy link ]
Reset link    Turn off
Send it only to people you want judging. They choose a username if they don't have one, and they're marked
"Joined by link". If you don't recognise someone marked that way, remove them and reset the link. They see lists
once the event starts, unless you let them in sooner. It stops working once you end the event.

Players who joined with an account are detected as playing. Players who joined without an account, or whose
names you typed in, are not.
```

| Element | Copy |
|---|---|
| `user_not_found` (changed) | `No account has the username "{input}". Check the spelling with them. If they don't have a username, send them the invite link below.` |
| The existing link's label (changed; decision #14's loud label) | `Judge page link, only works for judges you've added` |
| Its note (changed) | `The event shows up in their Judging list once they open it.` |
| Invite link label (decision #14's loud label) | `Invite link, anyone with it can join` |
| Invite link note (shown whether or not a link exists) | `Send it only to people you want judging. They choose a username if they don't have one, and they're marked "Joined by link". If you don't recognise someone marked that way, remove them and reset the link. They see lists once the event starts, unless you let them in sooner. It stops working once you end the event.` |
| No link yet | `Create invite link` (outline; `Creating…`). On failure: `Couldn't create the link. Try again.` |
| Link exists | The full URL (muted, `truncate`, so it can be selected by hand if the clipboard is refused) and `Copy link` (outline; `Copied` for 2 s). Below them, two text buttons: `Reset link` and `Turn off`. |
| Reset confirm (`ConfirmationDialog`) | Title `Reset the invite link?`. Description `The current link stops working. Judges who already joined keep their access. Send the new link to anyone who hasn't joined yet.` Confirm `Reset link`, cancel `Cancel`. On failure: `Couldn't reset the link. Try again.` |
| Turn off confirm (`ConfirmationDialog`) | Title `Turn off the invite link?`. Description `The link stops working. Judges who already joined keep their access.` Confirm `Turn off`, cancel `Cancel`. On failure: `Couldn't turn off the link. Try again.` |
| `eventEnded` | All invite-link controls are replaced with `The invite link stopped working when the event ended. Add judges by username instead.` |
| Row marker when `viaLink` (muted) | `Joined by link` |
| Row marker when `viaLink`, no seat, event not started (muted) | `Sees lists once the event starts` |
| Row marker when `viaLink` and `isPlayer` (amber; replaces `Also playing`) | `Playing, so they can't see lists`. It states only what is true now. It says nothing about whether they read lists before, which the code can't know about an earlier row of theirs. |
| Row button when `viaLink` and (`isPlayer` or not started) | `Let them see lists now` (text; `Letting in…`) → `letJudgeInAction`. On failure: `Couldn't let them in. Try again.` It isn't shown for a link judge in a started event with no seat, who already sees the lists. |
| Under the list, while any row shows that button (muted; one line, not in the row, so a row still fits 390 px) | `Once you let someone in, they keep access if they register to play.` |
| Its player warning (inline under the row, same words as the username add) | `{@username or "This account"} is playing in this event. As a judge they would see their opponents' lists.` with `Add anyway` (outline) and `Cancel`. |
| After a let-in, or "Add anyway" by username, on a link joiner | Their row is replaced with the returned one, so it reads as a judge the host added: the link markers and the button go at once. |
| After a removal, while a working link exists (A10) | `Removed. If they have the invite link, reset it.` |

There is still no confirmation on Remove. Adding the person again by username undoes the removal and the block
together.

The screen meant for projecting is the public live page (`/t/[code]`), not the Settings tab, so showing the full URL
here is acceptable. A host who projects their Settings tab would show the link, and a reset fixes that.

### 6.8 Lifecycle

| Moment | Result |
|---|---|
| Host creates the link | The link works for anyone signed in, subject to the checks. |
| Someone opens it signed out | Sign in or sign up, then back to `/invite/judge` with the token from `localStorage` (same browser, within 24 hours). |
| Someone joins before the start | A judge row with `accepted_at` set and `via_link` true. The event is on their Judging list as `Lists open at the start`, and they land on the judge page's waiting state. |
| The host starts the event | Link judges with no seat see the lists. Registration is now closed, so none of them can take a seat. |
| Someone joins after the start | The same row; they see the lists at once. |
| The host lets a link judge in | `via_link` goes false, after the player warning if they play. They see the lists at once, before the start or while playing, as a judge the host added by username does. |
| A link judge joins as a player (before the start) | No access before or after the start: the judge page reads "You're playing in this event", the event leaves their Judging list, and the host's row says so. The host lets them in (row button or username) with Add anyway to turn it on. |
| A link judge stops judging, then registers | They were never able to read before the start. Their row is gone, and the link now answers `is_player`. |
| Host resets the link | The old link is `dead` for everyone who hasn't joined. Joined judges are unaffected, and blocks stay. |
| Host turns it off | The same, and there is no link until the host creates one. |
| Host ends the event | The link answers `ended` from then on. Ending is final. |
| Host removes a judge | Their access ends as today (§8 of the 12-05 doc), and the link answers `blocked` for that account. |
| A judge stops judging | Their row is deleted with no block, so the link works for them again. |
| Event deleted | The link, blocks and judges cascade away. |

## 7. Part B: email invites (specified; not built)

Everything here waits for Tim's answer to §12 question 1.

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

**Expiry (B2).** An invite whose `sent_at` is more than 14 days old:
- is treated as gone. The invite page answers `dead`, and it no longer counts toward the cap;
- still shows in the host's panel, marked `Expired`, with `Cancel` and an `Invite again` that re-sends it.

No job deletes expired rows. They are filtered on read (`sent_at > now − 14 days`).

### 7.2 One box for a username or an email

The input placeholder becomes `Username or email` (aria-label `Judge's username or email`).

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

Usernames take `addJudgeAction`. Emails take `inviteJudgeByEmailAction`.

`JudgeInvitePreview` gains `kind: "link" | "email" | null`, and `JudgeInviteState` gains `wrong_email`.

### 7.3 Host-side actions (in `judge-actions.ts`)

**`inviteJudgeByEmailAction(tournamentId, email)`**: `{ success: boolean; error?: string; invite?: JudgeInviteRow; resent?: boolean }`
with `JudgeInviteRow = { id: string; email: string; sentAt: string; expired: boolean }`.

1. Not the host: `not_found`. Nothing is read further, written or sent.
2. `normalizeJudgeEmail` gives null: `invalid_email`.
3. The address equals the caller's own `lower(user.email)`: `is_host`.
4. Admin read of `tournament_judge_email_invites` for `(T, email)`. If one exists, expired or not, it is a re-send:
   skip step 5.
5. Admin count of `tournament_judges` for T, plus unexpired `tournament_judge_email_invites` for T. 20 or more:
   `too_many_judges`.
6. Admin count of `tournament_judge_invite_sends` where `sender_id = caller and sent_at > now − 24 h`. 20 or more:
   `daily_limit`.
7. Admin count of `tournament_judge_invite_sends` where `sent_at > now − 24 h`. 50 or more: `email_paused`.
8. Admin read of `tournaments.name` for T.
9. Mint a token, then upsert the invite `{ tournament_id, email, token_hash, invited_by: caller, sent_at: now }` with
   `onConflict: "tournament_id,email"`. On a re-send, this replaces the hash, so the earlier email's link dies.
10. Insert `{ sender_id: caller }` into `tournament_judge_invite_sends`. Every attempt counts, sent or failed.
11. `sendEmail({ to: email, subject, html })` (§7.7).
    - On failure: delete the invite by `id` and `tournament_id`, and return `email_failed`.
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

**`listJudgesAction`** adds `invites: JudgeInviteRow[]` from an admin read of `tournament_judge_email_invites` for T,
ordered by `sent_at`. `JudgeRow` gains `invitedEmail: string | null`.

**`addJudgeAction`**: the cap counts judges plus unexpired email invites.

### 7.4 Accepting an email invite

This uses the same page and actions as §6.5, with `kind: "email"`. The differences:

- **Lookup.** After a miss on `tournament_judge_links`, the resolver reads `tournament_judge_email_invites` by
  `token_hash` with `sent_at > now − 14 days`.
- **Who may accept.** Only a signed-in account whose `email_confirmed_at` is set and whose `lower(email)` equals the
  invite's `email`. This is checked right after the tournament read, before anything else about the event, and
  failing it gives `wrong_email`. It covers an account that already exists and one created after the invite was
  sent. In production no unconfirmed account has ever signed in, and every Google and Discord identity is verified
  (§3), so the confirmed check is a second line of defence.
- **No username needed.** The host typed the address, so the row can show it (§7.8).
- **Not refused for `ended` or `blocked`.** An email invite still works after the event ends: it is bound to the
  address, so it is no wider than adding a username after the end. The host sending it is the host choosing to add
  that person again.
- **No cap check at accept.** The invite already holds a slot.
- **The writes on `ok`:**
  1. Upsert the judge row `{ tournament_id: T, user_id: caller, added_by: invite.invited_by, accepted_at: now,
     invited_email: invite.email, via_link: false }` (`ignoreDuplicates`). `via_link` stays false because the host
     chose this person (B5). A later seat as a player doesn't cut their access, as for a username add.
  2. Delete the invite: `.eq("id", invite.id).eq("tournament_id", T)`.
  3. Delete the caller's own block: `.eq("tournament_id", T).eq("user_id", caller)`.
- **On `already_judge`:**
  1. The stamp.
  2. `update tournament_judges set invited_email = invite.email where tournament_id = T and user_id = caller and
     invited_email is null`.
  3. The invite delete, so the host's pending row doesn't linger.
- **Once accepted, the token is `dead` for everyone,** because its row is gone. The person who accepted reaches the
  event from their Judging list.
- **A player** gets `is_player`. The invite stays pending, so the host can cancel it after adding them by username.

`wrong_email` copy: `This invite was emailed to a different address than the one you're signed in with. Sign in
with the address it was sent to.` It comes with `Use another account` (outline), which signs out with the browser
client and goes to `/sign-in?redirectTo=%2Finvite%2Fjudge`. The stored token survives this state.

### 7.5 Bounding the sending (B1)

| Bound | Value | Where |
|---|---|---|
| Invites per event | 20, counting judges and unexpired invites together | step 5 |
| Invite emails per host | 20 in any 24 hours, re-sends included | step 6 |
| Invite emails on the whole site | 50 in any 24 hours | step 7. This leaves at least half of a 100-a-day quota for sign-up confirmations and resets. Tim should set it once the plan is known (§12). |
| Text the host controls | The event name only: HTML-escaped, runs of whitespace collapsed, cut to 80 characters with `…`. The subject is fixed. The host's username, email and any note are left out. | `judgeInviteEmail` |
| Recipients | One address per call. The validator refuses any string that could name two. | §7.2 |
| A host requirement before sending | **Tim's choice; none in this spec:** a minimum account age (say 7 days), or an event with at least one participant. | – |

**What these limits do and don't stop.** Google and Discord sign-ups skip Turnstile and arrive confirmed, so a new
sender costs one click. Three such accounts reach the 50-a-day site limit, after which nobody can send invites
until the window rolls. Each of those emails can carry 80 characters of the sender's own text. Mail clients turn a
bare domain in that text into a link. Bounces and spam reports count against `landofredemption.com`, which also
sends every sign-up confirmation and password reset, so the damage outlasts the day.

The limits bound the volume. They don't prevent the abuse, and they don't protect the domain's reputation. That is
the main reason §2 recommends holding Part B, and why the host requirement is offered as a choice.

**Race:** the count-then-send checks in steps 5–7 can be overrun by parallel calls from one host, just as the cap is
in `addJudgeAction`. Only the host can call them, and the overrun is at most the number of calls in flight.

### 7.6 Panel changes for Part B

| Element | Copy |
|---|---|
| Input placeholder | `Username or email` |
| Sent | `Invite emailed to {email}. It only works for an account with that address, for 14 days.` |
| Sent again (`resent`) | `Invite emailed to {email} again. The earlier email's link no longer works.` |
| `invalid_email` | `"{input}" isn't an email address we can send to. Check it and try again.` |
| `is_host` | `That's you. As the host you already see every list.` (the existing copy) |
| `too_many_judges` (changed) | `An event can have up to 20 judges, counting emailed invites. Remove one or cancel an invite to add another.` |
| `daily_limit` | `You've sent 20 invite emails today. Try again tomorrow, or send them the invite link.` |
| `email_paused` | `Invite emails are paused for today. Add them by username, or send them the invite link.` |
| `email_failed` | `Couldn't send the email. Check the address and try again.` |
| `user_not_found` (changed again) | `No account has the username "{input}". Check the spelling with them, or type their email address instead.` |
| Pending invite row | `{email}`, then `Invite emailed {Mon D}` (muted), then `Cancel` (`Cancelling…`; on failure `Couldn't cancel. Try again.`). |
| Expired invite row | `{email}`, then `Invite expired` (muted), then `Invite again` and `Cancel`. |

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
<p style="color:#71717a;font-size:13px;">This invite only works for an account with this email address, and only
for 14 days. If you don't have an account yet, sign up with this address. If you weren't expecting this email, you
can ignore it.</p>
```

`siteUrl()` is a third local copy of the helper in `members.ts` and `invites.ts`, as those two files do.

**Link scanners.** Outlook Safe Links and Gmail's scanner fetch the URL without the fragment, so a scan can't use or
consume the invite. Accepting also needs a button press.

**Click tracking must be off for this domain (B3).** A tracking redirect rewrites the link through Resend's own
domain. Whether the fragment survives that redirect depends on how it encodes and re-issues the URL. If it is
dropped, every invite arrives at "This invite link is incomplete". The concern is a broken invite, not a leak:
Resend already holds the message body.

### 7.8 What the host's row shows

The case asked about is an account with no username.

| Moment | Row |
|---|---|
| Invite sent, not accepted | `pat@example.com` · `Invite emailed Dec 6` · `Cancel`. This is identical whether or not an account with that address exists, and whether or not it has a username. The host learns nothing about the account. |
| Accepted, account has no username | `pat@example.com` · `Remove`. The label is `invited_email`, the address the host typed, which acceptance proved belongs to the account. The account's own email is never read for the host. |
| Accepted, account has a username | `@pat`, then `pat@example.com` in muted text after it, then `Remove`. |
| Judge added by username or link, no `invited_email` | As in Part A. |

A judge never sees an email address:
- The judge page, the Judging list and the invite page show none.
- The redeem actions return none, including the judge's own.

## 8. What stays true, and what changed

- **A judge with access sees and does exactly what #815 allows,** however they joined.
- **`tournamentAccess` changed for link judges only:** a judge whose row has `via_link` gets no access before the
  event starts, and none while they hold a seat in it (§6.3). Hosts, and judges the host chose (by username or the
  row's let-in), get exactly the result they got before, including before the start. #815's whole test net is re-run
  unchanged. Its host-only regression cases now also run with a link judge as the caller.
- **Every new table is default-deny,** reached only through the admin client, after host proof or token proof.
- **`requireHost` stays first** in publish, unpublish and the results toggle.

## 9. Races and known limits

- **Link accepts in parallel can pass the cap together.** Twenty-five people opening the link in the same second
  could take the event a little past 20. The cap is a bound, not a security line.
- **A removal and an accept in the same instant.** An accept that read "no block" just before the host's removal can
  insert after it. The host sees the person back on the next panel load and can remove them again.
- **A block is per account.** A removed person with the link and a second account can rejoin until the host resets
  it. That's why the panel says so after a removal.
- **A judge the host chose is trusted, as in #815.** Once the host lets a link judge in before the start, or adds
  anyone by username, that judge can read the lists and then register before the start; they keep access, and the
  panel shows `Also playing` afterwards. The start gate covers only judges the host never chose. The panel says so
  under the list while any row offers the let-in.
- **A player with a second account.** Someone who gets the link can make a second account (one click with Google),
  join as a judge with it, and play under their main account. Once the event starts, the second account has no seat,
  so it sees every list during the event. The host sees only an unfamiliar `@name · Joined by link`. This comes with
  a link anyone can use, and the start gate can't close it. The invite link note tells the host to remove anyone
  they don't recognise and reset the link.
- **Let-in racing a registration.** If the host taps `Let them see lists now` in the same moment the person registers
  by code, the seat read can come back empty and the mark is cleared without the player warning. The window is
  milliseconds wide; it is not fixed.
- **Player detection** still goes by account, as in #815 §9. A guest join or a name the host typed in isn't
  detected. Guest join works only on events that collect no decklists, and only before the start, so it gives a
  link judge nothing to read first; but a link judge who joined as a guest sees lists after the start. The panel's
  detection note says this.
- **The host can reopen registration through the API.** `host_can_access_tournaments` lets a host set `has_started`
  back to false on their own event; no screen does. A link judge could then register after reading. That is the
  host acting on their own event, who can already add anyone.
- **A sign-in that ends in another browser** loses the token (§6.1). Open the link again.
- **A token in `localStorage`** stays on a shared computer for up to 24 hours if the person walks away before
  finishing.

## 10. Deploy order

Apply **138 before merging**: merging deploys to production. 138 is additive (two new tables and a column with a
default), and the code on main today reads none of them, so applying it first is safe. If this code runs without
138:
- `tournamentAccess` asks for `via_link`, a column that doesn't exist yet. Every judge's read fails and is refused,
  including #815's judges (hosts are unaffected).
- `listJudgesAction` returns `load_failed`, so the whole Judges panel shows "Couldn't load judges.".
- `listJudgingAction` fails, so the Judging list disappears.
- `/invite/judge` shows "Couldn't open the invite".
- `removeJudgeAction` fails at the block write and removes nothing.

**The PR's Vercel preview runs against the production database.** Until 138 is applied, every judge flow on the
preview fails as above. The browser checks (§11.2) therefore need 138 applied first.

**Probes once 138 is applied (read-only):**
1. `select column_name, data_type, is_nullable, column_default from information_schema.columns where table_schema =
   'public' and table_name = 'tournament_judges' and column_name = 'via_link'` → `boolean`, `NO`, `false`.
2. `select count(*) from public.tournament_judges where via_link` → 0.
3. `select table_name, grantee, string_agg(privilege_type, ',') from information_schema.role_table_grants where
   table_schema = 'public' and table_name in ('tournament_judge_links', 'tournament_judge_blocks') group by 1, 2` →
   only `postgres` and `service_role`.
4. `select tablename, rowsecurity from pg_tables where schemaname = 'public' and tablename in
   ('tournament_judge_links', 'tournament_judge_blocks')` → both `true`.
5. `select count(*) from pg_policies where schemaname = 'public' and tablename in ('tournament_judge_links',
   'tournament_judge_blocks')` → 0.
6. `begin; set local role authenticated; select has_table_privilege('public.tournament_judge_links', 'SELECT'),
   has_table_privilege('public.tournament_judge_blocks', 'SELECT'); rollback;` → `false`, `false`. Then the same with
   `set local role anon` → `false`, `false`. Never a `select *` on the links table: it would print live tokens.
7. `select indexname, indexdef from pg_indexes where schemaname = 'public' and tablename = 'tournament_judge_links'`
   → the primary key on `tournament_id` and a unique index on `token_hash`.

## 11. Files

**New (Part A):**
- `supabase/migrations/138_tournament_judge_links.sql`.
- `lib/tournament/judgeInvites.ts`: pure. It holds `JudgeInviteState`, `JudgeInvitePreview`, `isInviteToken`,
  `JUDGE_INVITE_PATH`, `judgeInviteUrl(origin, token)`, `pickInviteToken`, `inviteTokenStaysStored(state)` and the
  storage constants.
- `lib/tournament/judgeInviteTokens.ts`: plain server module. `newInviteToken`, `inviteTokenHash`.
- `lib/analytics/withoutFragment.ts`: pure.
- `components/VercelInsights.tsx`: a client wrapper for `Analytics` and `SpeedInsights` with the `beforeSend`.
- `app/invite/judge/page.tsx`, `JudgeInvite.tsx` and `actions.ts`.
- Tests:
  - `lib/tournament/__tests__/judgeInvites.test.ts`;
  - `lib/analytics/__tests__/withoutFragment.test.ts`;
  - `app/tracker/tournaments/__tests__/judgeInvites.test.ts`.

**Changed (Part A):**
- `lib/tournament/access.ts`: `resolveTournamentAccess`, the start gate and the seat check for `via_link` (§6.3).
- `lib/tournament/judges.ts`: `JudgeRow.viaLink`, `JudgingEvent.listsAtStart`.
- `app/tracker/tournaments/judge-actions.ts`:
  - `getJudgeViewAction` returns `not_started` or `playing`;
  - `listJudgingAction` marks events waiting for the start and leaves out events where the person plays;
  - `listJudgesAction` (`linkToken`, `eventStarted`, `eventEnded`);
  - `addJudgeAction` and `removeJudgeAction`;
  - new: `newJudgeLinkAction`, `turnOffJudgeLinkAction` and `letJudgeInAction`.
- `app/tracker/tournaments/[id]/judge/JudgeView.tsx`: the `waiting` and `playing` states.
- `components/tournament/JudgingList.tsx`: the `Lists open at the start` chip.
- `components/tournament/JudgesPanel.tsx`: the invite link block, the markers, `Let them see lists now` with its
  player warning, the link labels and three copy changes.
- `app/decklist/my-decks/UsernameModal.tsx`: the optional `description`.
- `app/layout.tsx`: `<Analytics />` and `<SpeedInsights />` become `<VercelInsights />`.
- `app/tracker/tournaments/__tests__/_fakeSupabase.ts`: the new tables in its default-deny set.
- `app/tracker/tournaments/__tests__/judgeActions.test.ts` and `tournamentAccess.test.ts`:
  - expectations for `viaLink`, `linkToken` and `eventEnded`;
  - block writes counted as changes;
  - the A1 cases;
  - the regression net over both kinds of judge.

**Not touched:**
- `actions.ts`;
- the host page;
- the middleware;
- the auth pages and actions;
- `app/join/actions.ts` and `tournament_qr_join`, because the refusal lives in `tournamentAccess`.

**Part B only:** `supabase/migrations/139_tournament_judge_email_invites.sql`, and the Part B additions in §7.

### 11.1 Unit tests (node only; no network, no database)

They use `_fakeSupabase.ts` as #815's tests do. A spy on `console.log`, `console.warn` and `console.error` runs across
the invite test file, and the suite fails if any output contains a token.

**`lib/analytics/__tests__/withoutFragment.test.ts`:**
- cuts everything from the first `#`;
- leaves a URL without one unchanged;
- keeps the query;
- handles `#` alone and an empty string.

**`lib/tournament/__tests__/judgeInvites.test.ts`:**
- `isInviteToken`: accepts 43 base64url characters; refuses 42 or 44 characters, `+`, `/`, `=`, a non-string, and a
  path.
- `judgeInviteUrl` puts the token after `#`, never in the path or query.
- `pickInviteToken`:
  - a valid fragment wins over a stored token and is stored with `savedAt`;
  - an invalid fragment clears storage and returns no token, even with a fresh stored token;
  - `#` alone counts as a present, invalid fragment;
  - with no fragment, a stored token less than 24 h old is used and kept;
  - a stored token 24 h plus 1 ms old, from the future, unparsable, or with a bad token, returns no token and clears
    storage.
- `inviteTokenStaysStored`: true only for `ok`, `signed_out` and `already_judge`.

**`app/tracker/tournaments/__tests__/judgeInvites.test.ts`:**
- **Host link actions:**
  - `newJudgeLinkAction`, `turnOffJudgeLinkAction` and `listJudgesAction`, called by a stranger, signed out, **and by
    a judge of the event**, return `not_found`, write nothing, and return no `linkToken`;
  - the host creates a link, and the stored `token_hash` is the sha256 of the returned token;
  - a second call replaces the row (one row for T), and the old token then answers `dead`;
  - turning it off deletes only T's link, and a seeded link for T2 stays;
  - on an ended event, `newJudgeLinkAction` returns `ended` with no write;
  - `listJudgesAction` with no judges and a link returns `linkToken` (A5) and `eventEnded`.
- **Refusals, each run against both `getJudgeInviteAction` and `acceptJudgeInviteAction` (A6), each with no write:**
  - a non-token: `dead`, with no read;
  - signed out: `signed_out`, with no read;
  - an unknown token: `dead`;
  - an ended event: `ended`;
  - the host: `is_host`;
  - a blocked caller: `blocked`;
  - a participant of T: `is_player`. The seed also has the caller as a participant of T2, which must not count;
  - 20 judges: `full`. 19 judges: `ok` (A11).
- **The open-then-end case:** open says `ok`, the host ends the event, and accept returns `ended` with no write.
- **Usernames:** with no username, accept returns `needs_username` with no write. After the username is set, accept
  succeeds.
- **Accept:** inserts exactly one row: T, the caller, `added_by` the link's creator, `accepted_at` set and `via_link`
  true. A judge of T2 who uses T's link becomes a judge of T only.
- **Already a judge:** an unaccepted judge's accept stamps only their own row. The seed has another unaccepted judge
  of T and the caller's unaccepted row in T2, and both stay null. Removing either filter fails the test, checked by
  mutation.
- **Responses:** a JSON text scan of every redeem response finds no token and no user id. The `tournamentId` appears
  only for `is_host`, `already_judge` and success.
- **Blocks:**
  - `removeJudgeAction` writes a block for (T, user) only;
  - a failed block write removes nothing;
  - `addJudgeAction` clears the block, both on a new add and when the person is already a judge (A4);
  - `leaveJudgingAction` writes none;
  - a blocked user is still blocked after a reset (A11).
- **A1, a link judge who plays:**
  - a link judge who then joins as a player: `getJudgeViewAction` returns `playing`; `getSubmissionAction` returns
    `not_found`; `listJudgingAction` leaves the event out; `listJudgesAction` shows `viaLink` and `isPlayer`;
  - a judge added by username who later joins as a player keeps access, as in #815;
  - the host's `addJudgeAction` on that link judge returns `is_player`. With `allowPlayer` it clears `via_link`, and
    access, the Judging list entry and `getSubmissionAction` all come back;
  - adding a link judge who doesn't play clears `via_link` in this event only.
- **A1, the start gate (PR #822 review):**
  - a link judge before the start: `getJudgeViewAction` returns `not_started`, `getSubmissionAction` returns
    `not_found`, and no submission is read;
  - after the start: both serve them; accepting after the start gives access at once;
  - the Judging list shows the event with `listsAtStart` true before the start and false after;
  - a judge added by username sees lists before the start, as in #815, and their row isn't marked;
  - **accept, try to read, stop judging, register:** refused at every step, before and after the start; the link
    then answers `is_player`; no submission is ever read;
  - accept, register without leaving, then the start: `playing` throughout;
  - `listJudgesAction` reports `eventStarted`.
- **`letJudgeInAction`:**
  - before the start: clears `via_link` by user id in this event only (seeded link rows for T2 and for another
    link judge of T keep the mark), one write, and the judge sees lists at once;
  - a link judge who plays: `is_player` with nothing written; with `allowPlayer`, access;
  - a link judge with no username, playing: the same, which removes the old "can only be removed" limit;
  - clears that person's block in this event only;
  - a judge the host already chose: success with nothing changed;
  - someone who isn't a judge of T (a judge of T2 only, or a stranger): `not_found`, nothing written;
  - signed out, a stranger, a judge of T, the link judge themselves and another event's host: `not_found`, nothing
    written, with and without `allowPlayer`;
  - malformed ids: refused without throwing;
  - a failed update: `failed`, and the mark stays.
- **Regression net:** #815's host-only cases run for a judge added by username and for a link judge.
  `getJudgeViewAction` and `getSubmissionAction` serve a link judge who doesn't play in a started event.

**`tournamentAccess.test.ts`:**
- a link judge before the start is refused with `not_started`; another event having started doesn't count;
- after the start, with no seat, a link judge has access;
- a seat in T refuses with `playing` before and after the start, while a seat in T2 doesn't count;
- a failed seat read or event read refuses;
- a judge added by username with a seat, before the start, has access, and nothing beyond the judge row is read;
- the host never reads `participants`.

The new filters (the start read's tournament, the let-in seat read's tournament, and `listsAtStart`'s link check)
were each removed in turn, and tests failed each time.

### 11.2 Browser checks (owed; they write to production, so not run without Tim's OK)

The only database is production, and 138 must be applied first (§10). These need two accounts.

1. **The start gate and the let-in:** a link judge sees the waiting state ("Lists open when the event starts")
   before the start and the lists after it. On another event, the host's one-tap `Let them see lists now` lets a
   link judge in before the start.
2. The host creates the link on a phone, copies it, then resets it. The old link reads "This invite doesn't work
   anymore".
3. Signed out in a fresh browser: sign in with a password, then with Google, then a new sign-up confirmed in the same
   browser. Each lands on the confirm screen with no `#` in the address bar.
4. On an iPhone: sign up in Safari and confirm from the Gmail app. The Gmail app's browser shows "incomplete" with
   the "sign in once more" copy, and opening the link again in Safari works.
5. A bare `#` and a link cut short, on iOS Safari, both show "incomplete".
6. Two events' links opened in one browser before signing in: the second wins, and the first works when opened
   again.
7. No username: the modal, then Become a judge; the host sees `@name · Joined by link`.
8. A link judge then joins by code: the judge page says "You're playing in this event", the event leaves their
   Judging list, and Add anyway restores access.
9. Remove, then reopen the link: "The host removed you". Re-adding by username works.
10. End the event: the link answers `ended`, and the panel swaps its link controls.
11. **Analytics beacons carry no `#`.** On a Vercel deployment (localhost loads the debug script, which doesn't post),
    open `/invite/judge#<token>` with DevTools:
    - the `/_vercel/insights/view` request body: field `o` has no `#`;
    - switch tabs or navigate away to trigger the Speed Insights post: `metrics[].href` has no `#`.

    Check the request bodies, not the dashboard.
12. On a real phone: Copy link, and the 15-second deadline on a throttled connection.

## 12. Open questions for Tim

1. **Build email invites at all?** §2 recommends the link alone.
2. **The Resend plan and its daily quota, and whether Supabase's SMTP uses the same Resend account.** The code
   comment assumes the free tier (100 a day). Part B's site limit of 50 should follow from the answer.
3. **Resend click tracking for `landofredemption.com`.** It must be off for invite mail (§7.7). Is it?
4. **The Nationals footer.** `wrapEmailInTemplate`'s footer names Nationals and its dates, and the Forge and poster
   invites already carry it. Keep it on judge invites, or pass a plain footer?
5. **A host requirement before sending email** (minimum account age, or at least one participant), if Part B is
   built (§7.5).

## 13. Decisions Tim can overturn

| # | Decision | Whose | The alternative |
|---|---|---|---|
| 1 | One link per event, created by the host; none until then | brief | Every event has one from the start. That's simpler, but it's a credential nobody asked for. |
| 2 | Token in the fragment, handed through `localStorage` for up to 24 hours, with the fragment cut from Analytics | mine, A2/A3 | A path token like the Forge invites (`/invite/judge/<token>`). That's simpler and survives a sign-in in another browser, but the token lands in request logs, Analytics, the sign-in URL and account metadata. |
| 3 | The raw link token is stored, so the host can copy it again | mine | Hash only, shown once. Losing it then means a reset. |
| 4 | The link dies once the host ends the event | mine | It works until reset or turned off. |
| 5 | A host removal blocks the link for that account | the brief leaned this way | No block, and the panel tells the host to reset the link after a removal. |
| 6 | A link joiner must have a username | mine | Allow none. The host then sees "Account without a username · Joined by link". |
| 7 | A player is refused through the link | brief | – |
| 8 | A link judge sees lists only once the event has started, and none while they hold a seat in it, until the host lets them in (`Let them see lists now`, or by username, both through the Add anyway warning) | coordinator, A1 option (a) plus the PR #822 review's option (i) | Refuse joining by code to anyone who judges the event, which changes `tournament_qr_join` and the join page; or let link judges read before the start and accept that a player can read every list and then register. |
| 9 | A link joiner is marked "Joined by link" until the host lets them in | coordinator, A1/A7 | Keep the mark forever as a record. |
| 9a | Before the start, a link judge's event stays on their Judging list, with the chip `Lists open at the start` | mine, on the coordinator's lean | Leave it off until the start, as for a link judge who plays. |
| 10 | Two links stay in the panel, labelled "Judge page link, only works for judges you've added" and "Invite link, anyone with it can join" | mine, with the coordinator's labels | One link. The invite link already handles someone added but not yet accepted (`already_judge` stamps), so the judge page link could be dropped. |
| 11 | Part B: email invites built at all | open | See §2. |
| 12 | Part B: invites expire after 14 days | coordinator, B2 | 7 days, like the Forge invites, or never. |
| 13 | Part B: limits of 20 per host and 50 on the site, per 24 hours, with no host requirement | mine, B1 | Set them from the Resend plan, and add a host requirement (§7.5). |
| 14 | Part B: pending invites count toward the 20 | mine | Count judges only, with the limits as the only bound on sending. |
| 15 | Part B: the email carries only the event name, with no host username | brief | Add the host's `@username` so the recipient recognizes the sender. That's more host-chosen text in the mail. |
| 16 | Part B: one input box; an `@` after the first character means an email | brief | Two inputs. |
| 17 | Part B: a player is refused through an email invite too | mine | Hold the invite for the host to confirm. That tells the host the address belongs to a player in their event. |
