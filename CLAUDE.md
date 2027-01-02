# Land of Redemption

Web app for Redemption CCG tournaments, deck building, articles, and event registration.

## Tech Stack

Next.js 15 (App Router), React 19, TypeScript, Supabase (PostgreSQL + Auth), Tailwind CSS + shadcn/ui + Flowbite React, Vercel Blob (card images), Resend (email), SpacetimeDB (multiplayer game state), deployed on Vercel.

## Key Conventions

- **Supabase clients**: Server components/actions use `utils/supabase/server.ts`, client components use `utils/supabase/client.ts`. Never import server client in `"use client"` files.
- **Auth**: Supabase Auth + PostgreSQL role `registration_admin` for admin access. RLS enabled on all tables.
- **Server actions**: Located in `app/*/actions.ts` with `"use server"` directive. Deck actions are in `app/decklist/actions.ts`.
- **Migrations**: `supabase/migrations/` with numeric prefix (e.g., `001_create_deck_tables.sql`). Run via Supabase MCP or directly.
- **Styling**: Tailwind utilities first, dark mode via `next-themes`, `cn()` from `lib/utils.ts`.

## Parallel Agents / Avoiding Toe-Stepping

I dispatch multiple agents on this repo often. A single git working directory can only be on one branch with one set of uncommitted changes, so two agents sharing this checkout will clobber each other's branches, edits, and stashes. Rules for any agent that will edit files or run git:

- **Isolate with a git worktree.** Before working, create your own: `git worktree add ../rtt-<task> -b <branch> origin/main`, then do **all** work inside `../rtt-<task>` using **absolute paths**. Assume another agent owns the main checkout — never touch it. Commit, push, and open the PR from your worktree. Clean up with `git worktree remove` when done.
- **If you cannot use a worktree, stay in your lane.** Do **not** run `git checkout`/`switch`/`reset`/`stash` on the shared tree, and edit only the files you were explicitly assigned.
- **Sanity-check the tree.** Before and after git commands, verify `git status` and the current branch. If the working tree or branch is not what you left it (e.g. `git reflog` shows checkouts you didn't make), **stop and report** — don't push through; a sibling agent is likely active.
- **Never stage broadly.** Only `git add <your specific files>` — never `git add -A`/`.`/`-a` — so you don't sweep up another agent's in-flight work.
- **PRs base off `origin/main`** (fetch first), not off whatever branch happens to be checked out.

## Bash Commands / Avoiding Permission Prompts

Long compound Bash commands raise a permission prompt every time, even in auto and bypass mode. Keep each command short and readable at a glance:

- **One job per Bash call.** Worktree add, `node_modules` copy, `.env.local` copy, dev server start, and the test run are separate calls — never one chain.
- **Write scripts with the Write tool**, not `cat > file <<'EOF'` heredocs. Then run them with `node /absolute/path/script.mjs`.
- **Literal absolute paths only.** No `S=/some/path; cd $S && ...`, no `cd ../other-worktree` mid-chain, no `~`.
- **Start dev servers with `run_in_background: true`**, not `(nohup ... &)` inside a chain. Wait for the port in its own call.
- If a short, simple command still prompts, tell me the exact command.

## Dev Commands

```bash
npm run dev              # Dev server at localhost:3000
npm run build            # Production build
make update-cards        # Download latest carddata.txt and regenerate TypeScript
```

## Key References

| Topic | Location |
|-------|----------|
| DB schema | `prompt_context/context.md` |
| Pairing algorithm | `prompt_context/algorithm.md` + `utils/tournament/pairingUtilsV2.ts` |
| Deck rules | `prompt_context/redemption_deck_rules.md` |
| Paragon format | `prompt_context/paragon_format.md` + `lib/paragons.ts` (the 70 Paragons and their brigade minimums, kept by hand) |
| Deck validation | `app/decklist/card-search/utils/deckValidation.ts` |
| Deck state | `app/decklist/card-search/hooks/useDeckState.ts` |
| Card data access | `lib/cards/lookup.ts` — canonical `CARDS` / `findCard` / `CardData`. Backed by generated `lib/cards/generated/cardData.ts`; regen with `make update-cards`. |
| Nationals config | `app/config/nationals.ts` |
| Official REG (v11.1) | qrpnuz0u6exnvyt8.public.blob.vercel-storage.com/wp/wp-content/uploads/2026/11/REG_PDF_11.1.0.pdf (`DOCS.reg` in `lib/resources.ts`) |
| Official ORDIR (v8.0) | qrpnuz0u6exnvyt8.public.blob.vercel-storage.com/wp/wp-content/uploads/2026/12/ORDIR_PDF_8.0.0.pdf (`DOCS.ordir`). A copy sits at the repo root for `scripts/sync-duplicate-cards.ts`, which rebuilds the duplicate-card groups from it — re-run (or `--dry-run`) on every new ORDIR |
| Official Errata List (v1.1) | qrpnuz0u6exnvyt8.public.blob.vercel-storage.com/wp/wp-content/uploads/2026/12/REL_PDF_1.1.0.pdf (`DOCS.errataList`) — errata moved here out of the ORDIR in Nov 2026. Its ability, identifier and stat errata are applied to catalog text as overrides in /admin/catalog (card images stay as printed); the printed text (what the scanner reads, and what card grouping also matches on) is kept in `lib/cards/printedAbilities.json` — add a printing there when its errata lands |
| Deck Building Rules (v2.1) | qrpnuz0u6exnvyt8.public.blob.vercel-storage.com/wp/wp-content/uploads/2026/12/Deck_Building_Rules_2.1.pdf (`DOCS.deckBuildingRules`) |
| Design system | `prompt_context/design_system.md` |
| Custom theme (was Jayden) | `docs/superpowers/specs/2026-12-16-custom-theme-design.md` + `lib/theme/`; a token added to `.custom` in `app/globals.css` must also be added to `customThemeTokens` |
| Design anti-references | `prompt_context/design_anti_references.md` — Topdeck Nexus teardown (Nov 2026): what not to copy, with a 23-point smell test for new pages and the play table |
| Forge card versioning | `prompt_context/forge_versioning.md` — autosave vs proposals vs versions, who sees what, where the "why" lives |
| Forge set promotion ("big red button") | `docs/superpowers/specs/2026-08-22-forge-public-set-release-design.md` + `app/forge/lib/promote.ts`; overlay `scripts/data/forge-released.json` via `make pull-forge-releases`. Releasing a set end to end (print-file check, release day, follow-up PR order): the `release-forge-set` skill |
| Card aliases (`[[LAFS]]`) | `lib/cards/aliases.ts` + `app/admin/catalog/AliasEditor.tsx`; curated in /admin/catalog, baked into the overlay by `make pull-card-overrides` — an alias is live only after a deploy |
| Glossary shorthand (`[[EC]]`) | `lib/glossary/terms.ts` — 43 set codes and game terms, static; renders via `GlossaryMention` with a hover/tap expansion. Resolved AFTER cards and aliases; a test asserts the lists cannot overlap |
| Card artists (`CardData.artist`) | Matched at generation time by `scripts/lib/applyCardArtists.js` from a snapshot of the community "Redemption Card List" sheet (`scripts/data/card-artists-sheet.json`, refresh with `make pull-card-artists`), falling back to the scanner's credit line in `lib/scan/generated/printingCues.json`. A Forge-released card keeps its designer's `artistCredit` (frozen by `forge_promote_set`, migration 129). An `artist` override from /admin/catalog beats all of these. `''` = unknown. Searchable via the deck builder's Artist field; deliberately left out of "All" |
| Printed card numbers (`CardData.number`) | `scripts/data/card-numbers.json` (keyed by name and set code), read off the card images in Dec 2026 for the 22 sets that print one, applied by `scripts/lib/applyCardNumbers.js`; a Forge release brings its own, an /admin/catalog override wins. Faith of Our Fathers and Rock of Ages print tin numbers (Roman numerals), not card numbers. A list of one set sorts by them, a mixed list only End of Times (`lib/cards/defaultSort.ts`) |
| Foil versions (`CardData.hasFoil`) | The look is made once, in the picture itself: `lib/cards/foilLook.ts` via `app/api/foil/`, and `getCardImageUrl` returns it for a marked file (raise `FOIL_LOOK` in `cardImageUrl.ts` when it changes). `lib/cards/foil.ts` — a foil copy is its own printing key (`…|imgFile#foil`) in `collection_cards`, `trade_list_items`, the trade log, `card_prices` and `deck_cards` (migration 145). The deck builder's search shows it as its own card (`withFoils`), deck limits count it with the regular one, and the copies a deck holds as foil look foil in games. Which cards have one: `scripts/data/foil-cards.json` for sets already out (its `foilOnly` list is printings that exist only in foil: one count, always foil in games), or the Studio's "Has a foil version" checkbox for a Forge release (frozen by `forge_promote_set`, migration 144). Foil prices come from YTG's "(Foil)" listings (`foilPriceRows` in `lib/pricing/matching.ts`) |
| Catalog admin editor | `docs/superpowers/specs/2026-08-23-catalog-admin-editor-design.md` + `app/admin/catalog/`; overlay `scripts/data/card-overrides.json` via `make pull-card-overrides` |
| Goldfish mode | `prompt_context/goldfish_practice_mode.md` |
| Achievements | `lib/achievements/list.ts` (every achievement) + `app/achievements/` (your own, and `/achievements/<username>`); table `player_achievements` (migration 146), whose insert policy (last set in 151) names the ones a browser may claim for itself. Signed out, they wait in the browser until sign-in (`earn.ts`). A new one is always shown at the left of the screen, with `components/achievement-notice.tsx` |
| Learn to Play lesson lines | Scripts in `app/learn/lessons/<lesson>/lesson.ts`, registered in `registry.ts`. The owner rewords BaboonyTim's lines live on `/admin/lessons` (table `lesson_line_edits`, keyed by the script's exact words; `app/learn/lessons/lineEdits.ts`). **Before rewording a line in code, check the table for that lesson:** a code change to a line he has edited orphans his edit, and learners hear the code's words again. Spec `docs/superpowers/specs/2026-12-10-learn-lesson-line-editor-design.md` |
| Mobile touch support | `docs/superpowers/specs/2026-08-29-mobile-multiplayer-touch-design.md` + `app/shared/layout/camera.ts`; `npm run shots:mobile` for the screenshot matrix. Konva fires `tap` not `click` on touch — see the implementation notes. |
| Popups in a game (where they are centered) | `prompt_context/play_popups.md` — **every popup, prompt, message or scrim on a game table goes in an `overBoard()` wrapper** (`app/shared/layout/boardArea.ts`): the middle of the board, following the side window as it opens and closes. Never center one by hand or write the side window's width; `boardArea.test.ts` fails if you do |
| Goldfish design system | `prompt_context/goldfish_design_system.md` |
| Articles (posts) | `docs/superpowers/specs/2026-09-05-articles-design.md` + `app/articles/` (public) and `app/admin/articles/` (editor); `publish_posts` permission; markdown storage, `ArticleBody` is the one renderer |
| WordPress import | `docs/superpowers/specs/2026-09-06-wxr-import-design.md` + `scripts/import-wxr.ts` (`--dry-run` is safe; everything else writes prod). Converter lib in `scripts/lib/wxr/`; author map `scripts/data/wxr-authors.json`. |
| Card scanner | `docs/superpowers/specs/2026-10-26-card-scanner-design.md` + `lib/scan/` (matcher, cue table, prices) and `scripts/scan-eval/` (golden set, scorer, E0 runner); regen cues with `make update-scan-cues` |
| Deck photo import | `docs/superpowers/specs/2026-10-29-deck-photo-import-design.md` + `app/decklist/scan/` (the /decklist/scan page: tray, hand-off, `copy.ts`) + `lib/scan/deckSchema.ts`, `lib/scan/deckClassify.ts` (server classify), `lib/scan/deck.ts` (client-safe merge + reserve default), `lib/scan/crop.ts` + `lib/scan/cropPass.ts` (crop pass: re-reads short/sideways groups from upscaled crops before a hard deadline); `POST /api/scan` `mode=deck`; eval via `scripts/scan-eval/run.ts --mode deck` + `deckScore.ts`, crop tuning via `cropReplay.ts`. The reader is `app/decklist/scan/components/DeckPhotoReader.tsx`, hosted by /decklist/scan and, as the *From a photo* source, by /decklist/generate (`app/decklist/generate/PhotoSource.tsx`; `decklistText.ts` decides what text the PDF and image generators get; spec `docs/superpowers/specs/2026-11-03-generate-from-photo-design.md`) |
| Which cards an ability means ("an evil O.T. human") | `DeckCardMatch` in `lib/cards/cardAbilities.ts`, a list of which any one may fit, checked by `matchesDeckCard`. The one way to say it: the right-click menu, the marks on the table (`Group` in `app/play/lib/conditions.ts` adds what only the table knows, such as meek) and the battle rules (`Filter` in `lib/battleRules/abilities.ts`) all use it. Need something new? Add a field there, not a second way of saying it. For a card that counts as something else where it lies (a Covenant as an Artifact), pass the card as it counts now, as `asUsed` in `engine.ts` does |
| Battle rules (starter decks) | `lib/battleRules/`: a pure rules engine for K and L starter deck cards, for the AI opponent. `engine.ts` runs one battle. `state.decision` lists every legal move, `play(state, i)` makes one. Abilities are keyed by exact printed text in `abilities.ts`, so rewording a K or L card fails its test until the entry is updated. `__tests__/workedBattles.ts` holds the battles Tim checks. `game.ts` plays a whole game on top of it (`createGame`, `playGame`): setup, turns, territory, Artifacts and winning; `__tests__/workedGame.ts` is the game Tim checks |
| "Prevent the next …" and "negate all …" in battle | `app/play/lib/preventNext.ts` follows them through the move log and card text (no server state): a bolt on the card that does it (filled while it negates, hollow while it waits for the next card or the table is not sure; no text in the battle), the "Prevented" / "Negated" stamps, and the stamp that crumbles on a card that cannot be prevented or negated (`app/shared/components/CardStamp.tsx`). `massNegate.ts` reads "Negate Heroes", "Prevent Enhancements" and the like. `conditions.ts` reads and checks the conditions ("While 2 or more martyrs are in battle", "if used by a Philistine", "Cannot be prevented if …"). Unclear text gives a question mark. Dominants are ignored. "Cannot be negated / prevented / interrupted" given to other cards (Golgotha, Ram's Horn, Deborah) is `grants.ts`: a modifier counts from when a card is played, and "protect" abilities are not part of it. A card whose giving text cannot be read leaves a question mark in battle. What the table cannot see it asks in the battle's own header (`AskBar.tsx`; `asks.ts` decides what), in the same place and colours as a game against the computer: no box, and no words for what the table shows: no card names or numbers (the card it is about has a gold edge instead), and whose initiative it is moves to the left meanwhile. A question about cards is answered by clicking one on the table, never by a button with its name, however few there are: the cards that can be chosen have a blue ring (`PICK_COLOR`, used for nothing else, in games against the computer too), a quieter one away from the battle when there are many. It asks which card to negate (`picks.ts` reads "negate an evil card"; only cards that were there when it was played and that it would do something to are lit, characters in a Territory included, and the question goes once the battle moves on), who used an Enhancement and which side of a two-sided one, those two only when the answers give different results. A card that "may" negate or prevent (Lazarus, "You may convert a Bethany Hero to meek to negate evil cards") asks its player Yes or No (`optionOf` in `preventNext.ts`). Answers are notes on the cards ("Used by Caleb", "Played as good", "Negate used"), read back from the log; a card that comes into battle again is asked again. While a card travels out of the battle or a Territory, `usePrevents.ts` keeps the marks as they were until it lands. Three Woes writes "Negated by Three Woes", which the server does not clear with the battle; its player's client clears it after a round. `isOccupied` in `conditions.ts` tells whether a character lies on a Fortress (Tower of Thebez). Left out on purpose: abilities that stop only one kind of ability (Satan's Seat), and Artifacts, Fortresses and Lost Souls that work from outside the battle, except "Pigs", "Accusers", "Salty" and "Punisher" (`lostSouls.ts`: they stop while a card anywhere in play negates Lost Souls) and the "Humble" Lost Soul (`humble.ts`: goes by the hand sizes when the card was played, worked out from the log; a modifier, so negating it does nothing; it pulses when it saves a card) |
| Restricts ("Restrict good Dominants", Hezekiah's Signet Ring, Herodias) | `app/play/lib/restricts.ts` reads the restricts on searching piles and playing Dominants or Enhancements, and works out from the table and the log which are working; `useRestricts.ts` turns that into a light lock on the card that restricts, dark locks on the piles and hand cards of the player at this screen, and the question before a move ("Search Anyway", "Play Anyway"), which never blocks. Hand locks show only to that player. Looking at your own Reserve or a discard pile asks nothing, taking a card out does. Glory of the Lord (2024) is a "this turn" one (`thisTurn`): it is in the discard pile by then, so its picture with a lock stands beside whose turn it is until the turn ends (`RestrictedThisTurn.tsx`), and a lone priest in battle has a green open lock (`isSpared`). A weapon in hand has no lock, as equipping it in a Territory is not playing it. Only what is certain locks. Left out: choices ("draw 1 or restrict"), named cards, how a battle ended ("if block is successful"), and restricts on attacking, drawing and anything else. Meshach protects, he does not restrict |
| The battle keeps itself tidy (online games, "Auto Organize" in the gear menu) | `app/play/utils/battleRow.ts`. What is stored when a card is set down is its side and its character (`battleSpots`: an Enhancement lies on its character, and stays with it for good); where cards are drawn is worked out on each screen for both sides (`layOutBattle`), so nothing is sent to tidy up. Never read a battle card's stored `posX` as where it is on the screen: use `placeInBattle` in `MultiplayerCanvas.tsx`. Lessons and the game against the computer place their own cards |
| Who is discarded when a battle ends (online games) | `app/play/lib/battleLosers.ts`: Win Battle, Battle Lost and End Battle discard the characters beaten by the numbers, on both sides, just before the battle ends (`finishBattle` in `MultiplayerCanvas.tsx`, no server state; the calls go out together so that one Undo takes it all back). Where the table is not sure (first strike in a mutual destruction, an unknown X, numbers that do not agree with the button) it asks "Was this character defeated?" first. An ignored character is a withdrawn one, so whoever is still in battle was not ignored. Left out: protection (a protected character is discarded), ending the battle with the phase bar or End Turn, "instead of being discarded" abilities, and lessons, where the learner discards them |
| Tossing (Herod's Temple, Roman Spearmen) | `app/play/lib/toss.ts` reads every toss text; a test fails when a new card says "toss" in words it cannot read. `tossOffers` says what can be tossed now, and the question at the battle (`AskBar.tsx`) lets the player of the Enhancement click a character of their opponent, whichever card tosses it (Jeremiah's toss of an evil Enhancement hits a Hero); "Toss" in the menu of an Enhancement in battle does the rest. No server state: a toss is a note on the Enhancement ("Tossed at Goliath #123", `tossNote.ts`) and then its discard, sent together so that one Undo takes both back, and the decrease is worked out from the log. When the card that tossed is negated afterwards, the table of the Enhancement's player puts it back where it was played from, mostly the hand (`undoneTosses`), which ends the decrease; that player gets a button instead when it is not certain, or after an Undo or a reload. The throw is `tossPose` in `cardTravel.ts`; the totals drop when it hits. Not done for the player: discarding a character at 0 toughness, and Casting Stones, which tosses from the deck |
| Choosing who blocks or attacks (Daniel, the Treasured; Herod the Great) | `lib/cards/chooseOpponentAbilities.ts` lists the cards, copied in `spacetimedb/src/`; a test fails when a new card prints it and is not listed. REG, Choose Opponent: the character must be owned by the opponent and in a Territory, and all characters on its side of the battle go home while their Enhancements stay. From the card menu, in battle only: `app/play/lib/chooseOpponent.ts` finds who can be chosen, and the question in the battle's header lights them (`choosingAsk` in `MultiplayerCanvas.tsx`). No server state. Characters that a Fortress protects are left out (`fortressProtection.ts` lists those Fortresses, and a test fails when a new one is not in it); while something may be negating protect abilities, they are not. Left to the players: "if alone" and the like, protection by any other card, "male", once per game, and Provisions and Lamenting for Jepthah's Daughter |
| Star of Bethlehem ("Activate up to X good * abilities") | `app/shared/components/StarActivation.tsx`: a window to click the star cards in (hand, in play, discard pile), then a bar with one star at a time; the Star goes to the discard pile at the end. The window says which use of two this is (`starActivations`, from the log since `GAME_STARTED`; practice mode keeps its own count) and never blocks a third. `lib/cards/starCards.ts` reads the stars. The bar offers what `cardAbilities.ts` has for the star (an entry with `'hand'` in `sourceZones`), or else a button for the pile the star takes a card from. Its only server part is `activate_stars`, which shows the hand cards and writes the log |
| Exchanges in the card menu ("Exchange a card from hand with …") | `app/shared/utils/exchangeAbility.ts` runs them for online games and practice mode: the card given is clicked on the table (blue ring), a card taken from a pile comes from its window, and a swap is two moves sent together so that one Undo takes both back. Which cards: read from the card text by `scripts/generate-deck-search-abilities.mjs` into both `deckSearchAbilities.ts` copies, with the wordings it cannot read written out in `EXCHANGES` and the cards left out, with the reason, in `NO_EXCHANGE`. The run stops when a new Rotation card says "exchange" in words it does not know |
| Right-click draws ("Draw 2", "Draw X…", "Each player draws 1") | `scripts/generate-draw-abilities.mjs` reads them from card text into `lib/cards/drawAbilities.ts` and its copy in `spacetimedb/src/`: run it after `make update-cards`. Conditions and costs stay with the player. X is filled in when `useXValues.ts` can count it, and the opponent is asked before they draw. The log entry names the card, so the Negate prompt knows what drew |
| The X on a card ("X = 5") | `app/play/lib/xValue.ts` reads "X = # of …" from the identifier and counts it on the table; `useXValues.ts` does so for every face-up card in play in online games, for the badge on the card and the battle totals. Text it cannot read, or a count in doubt (a card that could be good or evil), gives no badge and a "?" in the totals. The badge shows only when the X counts: in battle, in a printed strength or toughness, or on the card pointed at. Hannah and Matthew count once the hand is revealed |
| Negating from outside a battle: "Negate opponents' neutral cards" (Enosh), "Negate characters" (Holy of Holies), "in territories" (Mary of Bethany) | `app/play/lib/standingNegate.ts`, in a battle or not: (a Hero in battle that negates Sites, Artifacts, Fortresses, Covenants or Curses counts too, as Cornelius does: `negatesPlaces` in `lostSouls.ts`) `replay` plays the whole game log through again to tell which of two that negate each other was active first, so keep it quick (texts are read once, and a card that has not moved is the same object). A negated card is dimmed with a ⊘ and the card that does it has a lightning bolt (`app/shared/components/NegationMarks.tsx`); pointing at either outlines the other, and the card menu names it. Never a question mark outside a battle: only what is certain is dimmed. Of the characters in a Territory only territory class ones are dimmed, as no other has an ability there ("Distressed", Mary of Bethany). "Negate evil cards" and "negate good cards", played in a battle too, also dim Fortresses and the Enhancements placed on the table ("Place on a Hero: …"; `reachesOutside`), but no active Curse or Covenant, which is neutral. A negate that comes back in a later phase leaves alone what became active meanwhile, so those stay bright. "Not negated" in the card menu rules a card out for the rest of the game. Left out: Heroes that do it only in battle (except on the Lost Souls, Sites, Artifacts and the like that `lostSouls.ts` follows), Lost Souls that negate other Lost Souls, and Paragon's shared Land of Bondage. Possessing Spirit on the other side of the table goes by what reached it where it was played (`placedAcross`) |
| Cards moving between places (online games and lessons) | `app/play/lib/cardTravel.ts` (which cards) + `app/play/components/CardTravel.tsx` (the moving picture). The real card is hidden until it lands, so a new badge, glow or prompt about a card should read `landedMyCards` / `landedOpponentCards` or `travelingIds` in `MultiplayerCanvas.tsx`, or it shows before the card arrives. A card the player cannot see travels as a card back |
| AI opponent (starter decks) | `lib/battleRules/ai.ts`: plays `game.ts` one legal move at a time. It redeals every card it can't see before thinking (a test holds it to that), then plays each option on and keeps the best. Play-outs learn from each other which replies work, for both players, and fall back on quick instincts (`follow`). `app/play/ai/` is the page, K against L only, with no server: it is the online table itself (`MultiplayerCanvas`) on a stand-in connection (`localTable.ts`), whose rows come from the rules (`tableRows.ts`) and whose moves are limited by the lesson gate. `choices.ts` turns the list of legal moves into one card at a time, picked on the table, in its card menu or in the search window; a test holds it to never listing cards as buttons. `offers.ts` decides when to stop and ask about Dominants. The AI thinks in `ai.worker.ts`; its Easy level (`?level=easy`, where the lessons link) only glances and errs, keeps Son of God for its own turn (`easyMove`), and starts from a deal that asks the player nothing before the first turn (`opening.ts`). A game starts with a roll for who goes first (`roll` in `createGame`), shown on the online game's `PregameCeremonyOverlay`. `savedGame.ts` keeps the game in the browser: raise its key when the game state changes shape. `app/play/components/PlayComputer.tsx` starts or continues it from /play and the end of /learn. /play has a tab for the computer and one for people (`PlayTabs.tsx`), and opens on what the player last started (a cookie, `app/play/lib/playTab.ts`), or else on people for accounts over 7 months old and on the computer for everyone else; `/play?tab=people` picks one. `CardFlights.tsx` carries a card from its old place to its new one. A finished game is sent to `app/api/ai-games/`, which replays the moves (`lib/aiGames/replay.ts`) and keeps the game in `ai_games` (migration 149, private). The bug button on the table sends a note with the game so far to `app/api/ai-games/reports/`, kept in `ai_game_reports` (migration 150, private) and emailed |
| Bug reports | `components/bug-report/`: one form, opened on top of any page with `openBugReport()` or `ReportBugLink`, never by navigating, as that would lose unsaved deck edits or end a waiting game. `/tracker/bug` is the same form as a page. `app/api/bug-reports/` checks Turnstile and the hourly limits and saves to `bug_reports` (migration 152, private) with screenshots in the private bucket `bug-screenshots`. `safePage` in `lib/bugReports/page.ts` strips secrets from page addresses: add any new route that has one. `/admin/reports` (superuser) lists these and `ai_game_reports`; both share 20 emails a day, and a daily cron deletes them 90 days after Done or after a year, as the Privacy page promises |
| Game records | `lib/gameRecords/` + `app/api/cron/save-games/`: every online game is copied off the live server into `game_records` (migration 148, private), because the server deletes it after about a day. The database emails when the copying stops (`check_game_records`) |
| Multiplayer design spec | `docs/superpowers/specs/2026-03-23-multiplayer-spacetimedb-design.md` |
| Battle zone design | `docs/superpowers/specs/2026-07-12-battle-zone-design.md` |
| SpacetimeDB SDK rules | `spacetimedb/CLAUDE.md` — **READ THIS before writing any SpacetimeDB code.** Contains critical SDK gotchas, hallucinated API warnings, and correct patterns. |

## Design Context

### Users
Competitive and casual Redemption CCG players who need to build decks, register for tournaments, and track events. They come with intent — searching cards, tweaking decklists, checking pairings mid-round. Mobile usage is high (players at tables checking standings on their phones). The job: get tournament and deck tasks done quickly with zero friction.

### Brand Personality
**Clean, serious, professional.** This is a tool for players who take their game seriously. No whimsy, no clutter — every element earns its place. The interface should feel like a sharp, well-built instrument.

### Aesthetic Direction
- **Visual tone:** Data-dense and functional, inspired by Moxfield/Archidekt. Information-forward with clear hierarchy. Neutral slate-tinted palette (tokens in `app/globals.css`) with green as the single accent for actions and states; rules in `prompt_context/design_system.md`.
- **Typography:** Geist Sans for UI, Cinzel for display/headers where biblical gravitas is needed. Prioritize legibility at small sizes on mobile.
- **Theme:** Light and dark mode (system default). Light mode is near-white with subtle background imagery; dark mode is rich and immersive.
- **Anti-references:** Avoid overly flashy game UIs (Hearthstone-style heavy textures), generic Bootstrap looks, or cluttered dashboards. No gratuitous animation or decoration. Worked teardown with evidence: `prompt_context/design_anti_references.md`.

### Design Principles
1. **Function over form** — Every UI element must serve a clear purpose. Data density is a feature, not a bug. Optimize for task completion speed.
2. **Mobile-first** — Design for phone screens at tournament tables first, then scale up. Touch targets, readable text, and one-handed operation matter.
3. **Quiet confidence** — The interface should feel professional and restrained. Use subtle motion (Framer Motion, GSAP) to reinforce interactions, not to decorate.
4. **Clarity at a glance** — Players glance at screens mid-game. Information hierarchy, contrast, and scannability are critical. Use whitespace and typography to guide the eye.
5. **Consistency** — Use shadcn/ui components and Tailwind design tokens uniformly. New UI should feel like it belongs with existing UI.

# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.