"use server";

import { createClient } from "@/utils/supabase/server";
import { getSupabaseAdmin } from "@/lib/pricing/supabase-admin";
import { computeFinalStandings } from "@/lib/tournament/standings";
import { buildStateFromSupabase } from "@/utils/tournament/stateAdapter";
import { generateJoinCode } from "@/lib/tournament/joinCodes";
import {
  buildDeckSubmission,
  checkSnapshotCards,
  cleanSnapshotCards,
  type DeckSnapshot,
} from "@/lib/tournament/deckSubmission";
import { coverChoices } from "../../decklist/pickCovers";
import { FORMAT_IDS, normalizeTournamentFormat, type FormatId } from "@/lib/formats";
import { planEventTypeChange } from "@/utils/tournament/eventType";
import { canRequireDecklists } from "@/utils/tournament/categoryDefaults";
import { checkDeck, type DeckCheckCard, type DeckCheckIssue } from "@/utils/deckcheck";
import { derivePreviewCards } from "@/lib/tournament/previewCards";
import { tournamentAccess } from "@/lib/tournament/access";

// System user that owns published tournament deck copies
const REDEMPTIONCCG_USER_ID = "a0a8e980-f372-4ebd-be25-d2f26507e98f";

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** "Name - 2nd Place - Tournament" (no place segment when unplaced). The one
 * naming rule for a published deck copy, used at publish time and again when
 * a post-event repair moves the placings. */
function publishedDeckName(
  participantName: string,
  place: number | undefined,
  tournamentName: string,
): string {
  const placeStr = place ? `${ordinal(place)} Place - ` : "";
  return `${participantName} - ${placeStr}${tournamentName}`;
}


// Reads on the default-deny tables (tournament_deck_submissions,
// tournament_join_blocks) go through the admin client, which bypasses RLS
// entirely — so authority must be proven first. A user-scoped read of the
// tournament row only succeeds (RLS: host_can_access_tournaments) if the
// caller IS the host; that's the proof.
async function requireHost(tournamentId: string): Promise<{ userId: string } | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: t } = await supabase
    .from("tournaments")
    .select("id")
    .eq("id", tournamentId)
    .maybeSingle();
  return t ? { userId: user.id } : null;
}

// The only pointer to a published copy is tournament_decklists.published_deck_id, and nothing in the database
// removes a copy when that row goes (the foreign key only clears the pointer). So whatever deletes the row, or
// the tournament above it, takes the copy down first with this. The copy's cards go with it (deck_cards
// cascades). Limited to the system user's decks, so it can never delete a player's own deck. Callers must have
// proven host authority: the admin client bypasses RLS.
async function deletePublishedCopies(deckIds: string[]): Promise<boolean> {
  const { error } = await getSupabaseAdmin()
    .from("decks")
    .delete()
    .in("id", deckIds)
    .eq("user_id", REDEMPTIONCCG_USER_ID);
  if (error) console.error("Error deleting published deck copies:", error);
  return !error;
}

// ─── Types ──────────────────────────────────────────────────────────

export interface TournamentDecklistRow {
  id: string;
  tournament_id: string;
  participant_id: string;
  deck_id: string | null;
  deck_name: string;
  deck_format: string | null;
  deck_card_count: number;
  preview_card_1: string | null;
  preview_card_2: string | null;
  submission: {
    deckName: string;
    cardCount: number;
    isLegal: boolean | null;
    submittedAt: string;
    source: "player" | "host";
  } | null;
}

export interface DeckSearchResult {
  id: string;
  name: string;
  format: string | null;
  card_count: number;
  preview_card_1: string | null;
  preview_card_2: string | null;
  paragon: string | null;
  is_public: boolean;
  username?: string | null;
}

// ─── Load tournament decklists ──────────────────────────────────────

export async function loadTournamentDecklistsAction(tournamentId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("tournament_decklists")
    .select(`
      id,
      tournament_id,
      participant_id,
      deck_id,
      decks!tournament_decklists_deck_id_fkey (
        name,
        format,
        card_count,
        preview_card_1,
        preview_card_2
      )
    `)
    .eq("tournament_id", tournamentId);

  if (error) {
    console.error("Error loading tournament decklists:", error);
    return { success: false, error: error.message, decklists: [] };
  }

  // Submissions live in a default-deny table (host-only). Only merge them in
  // for confirmed hosts; anyone else still gets the plain decklist rows.
  const submissionMap = new Map<string, any>();
  const host = await requireHost(tournamentId);
  if (host) {
    const admin = getSupabaseAdmin();
    const { data: subs } = await admin
      .from("tournament_deck_submissions")
      .select("participant_id, deck_snapshot, is_legal, submitted_at, source")
      .eq("tournament_id", tournamentId);
    for (const s of subs ?? []) {
      submissionMap.set(s.participant_id, s);
    }
  }

  const decklists: TournamentDecklistRow[] = (data || []).map((row: any) => {
    const sub = submissionMap.get(row.participant_id);
    const snapshot = sub?.deck_snapshot as DeckSnapshot | undefined;
    // Main deck only — `decks.card_count` excludes reserve and maybeboard
    // everywhere else in the app (saveDeckAction), and the public v1 API
    // documents the column as main-zone-only. Counting every zone here made a
    // submitted deck read "61c" against the "51c" the deck builder and
    // /my-decks show for the very same deck.
    const cardCountFromSnapshot = snapshot
      ? snapshot.cards.reduce((n, c) => (c.zone === "main" ? n + c.quantity : n), 0)
      : 0;
    // The `decks` join fails when deck_id is null (deck deleted) or the deck
    // is private and inaccessible under RLS. Fall back to the submission
    // snapshot for name/count in that case rather than showing "Unknown".
    const deckJoinFailed = !row.decks;

    return {
      id: row.id,
      tournament_id: row.tournament_id,
      participant_id: row.participant_id,
      deck_id: row.deck_id,
      deck_name: deckJoinFailed && snapshot ? snapshot.deckName : row.decks?.name || "Unknown",
      deck_format: row.decks?.format || null,
      deck_card_count: deckJoinFailed && snapshot ? cardCountFromSnapshot : row.decks?.card_count || 0,
      preview_card_1: row.decks?.preview_card_1 || null,
      preview_card_2: row.decks?.preview_card_2 || null,
      submission: sub
        ? {
            deckName: snapshot?.deckName ?? "Deck",
            cardCount: cardCountFromSnapshot,
            isLegal: sub.is_legal,
            submittedAt: sub.submitted_at,
            source: sub.source,
          }
        : null,
    };
  });

  return { success: true, decklists };
}

// ─── Search decks (admin's own + public) ────────────────────────────

export async function searchDecksForTournamentAction(query: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Not authenticated", decks: [] };
  }

  const term = query.trim();
  if (!term) {
    return { success: true, decks: [] };
  }

  // Search admin's own decks
  const { data: ownDecks } = await supabase
    .from("decks")
    .select("id, name, format, card_count, preview_card_1, preview_card_2, paragon, is_public, user_id")
    .eq("user_id", user.id)
    .ilike("name", `%${term}%`)
    .order("updated_at", { ascending: false })
    .limit(10);

  // Search public decks (excluding own; unlisted decks aren't discoverable here)
  const { data: publicDecks } = await supabase
    .from("decks")
    .select("id, name, format, card_count, preview_card_1, preview_card_2, paragon, is_public, user_id")
    .eq("visibility", "public")
    .neq("user_id", user.id)
    .ilike("name", `%${term}%`)
    .order("view_count", { ascending: false })
    .limit(10);

  // Get usernames for public decks
  const publicUserIds = [...new Set((publicDecks || []).map((d: any) => d.user_id).filter(Boolean))];
  let usernameMap = new Map<string, string>();
  if (publicUserIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, username")
      .in("id", publicUserIds);
    for (const p of profiles || []) {
      if (p.username) usernameMap.set(p.id, p.username);
    }
  }

  const results: DeckSearchResult[] = [
    ...(ownDecks || []).map((d: any) => ({
      id: d.id,
      name: d.name,
      format: d.format,
      card_count: d.card_count || 0,
      preview_card_1: d.preview_card_1,
      preview_card_2: d.preview_card_2,
      paragon: d.paragon ?? null,
      is_public: d.is_public,
      username: "You" as string | null,
    })),
    ...(publicDecks || []).map((d: any) => ({
      id: d.id,
      name: d.name,
      format: d.format,
      card_count: d.card_count || 0,
      preview_card_1: d.preview_card_1,
      preview_card_2: d.preview_card_2,
      paragon: d.paragon ?? null,
      is_public: d.is_public,
      username: usernameMap.get(d.user_id) || null,
    })),
  ];

  return { success: true, decks: results };
}

// ─── Attach deck to participant ─────────────────────────────────────

export async function attachDeckToParticipantAction(
  tournamentId: string,
  participantId: string,
  deckId: string
) {
  // Only the tournament's host may attach a deck, and participantId must
  // actually belong to tournamentId. requireHost alone only proves the
  // caller hosts SOME tournament (their own) — the admin upsert further
  // below (onConflict: "participant_id") bypasses RLS entirely, so without
  // this check a host of tournament T_a could pass a victim's participantId
  // (participant UUIDs of published tournaments are publicly readable via
  // migration 017's published-decklists policy) and repoint the victim's
  // tournament_deck_submissions row at T_a, destroying that immutable
  // record. Same pattern removeParticipantWithBlockAction already uses.
  const host = await requireHost(tournamentId);
  if (!host) return { success: false, error: "not_found" };

  const admin = getSupabaseAdmin();
  const { data: participant } = await admin
    .from("participants")
    .select("id")
    .eq("id", participantId)
    .eq("tournament_id", tournamentId)
    .maybeSingle();
  if (!participant) return { success: false, error: "not_found" };

  // The deck must be one the host may read: their own, or one that is not private (the rule
  // buildDeckSubmission enforces). Checked before anything is written: publishing copies a deck that has
  // no submission straight from the live deck, so a standing attach of someone else's private deck would
  // become a public copy of it.
  const { data: deckAccess } = await admin
    .from("decks")
    .select("user_id, visibility")
    .eq("id", deckId)
    .maybeSingle();
  if (!deckAccess) return { success: false, error: "deck_not_found" };
  if (deckAccess.user_id !== host.userId && deckAccess.visibility === "private") {
    return { success: false, error: "deck_not_accessible" };
  }

  const supabase = await createClient();

  // Upsert: if participant already has a deck, replace it
  const { data: existing } = await supabase
    .from("tournament_decklists")
    .select("id")
    .eq("participant_id", participantId)
    .eq("tournament_id", tournamentId)
    .single();

  if (existing) {
    const { error } = await supabase
      .from("tournament_decklists")
      .update({ deck_id: deckId })
      .eq("id", existing.id);

    if (error) {
      console.error("Error updating tournament decklist:", error);
      return { success: false, error: error.message };
    }
  } else {
    const { error } = await supabase
      .from("tournament_decklists")
      .insert({
        tournament_id: tournamentId,
        participant_id: participantId,
        deck_id: deckId,
      });

    if (error) {
      console.error("Error attaching deck:", error);
      return { success: false, error: error.message };
    }
  }

  // Record a host-side submission snapshot (default-deny table — admin
  // client, host authority already confirmed above). Best-effort: the deck's
  // access was checked before the attach was written, so a snapshot is skipped
  // only when the deck read fails here (deleted in between, say); the attach
  // above stands either way.
  const { data: tournament } = await supabase
    .from("tournaments")
    .select("deck_format, decklists_published")
    .eq("id", tournamentId)
    .maybeSingle();
  const format = normalizeTournamentFormat(tournament?.deck_format);

  let snapshot: DeckSnapshot | null = null;
  let isLegal: boolean | null = null;
  let issues: DeckCheckIssue[] | null = null;

  if (format === null || format === "Other") {
    // No declared tournament format -> a legality verdict would be
    // meaningless, so we can't route this through buildDeckSubmission
    // (which requires a FormatId). Still snapshot the cards so the host
    // has a record — but this reads via the ADMIN client, which bypasses
    // RLS entirely, so we must re-enforce the same access rule
    // buildDeckSubmission enforces by hand (deckSubmission.ts:47-49):
    // the requester must own the deck OR it must not be private. Without
    // this, a host on a no-format tournament could attach ANY deck UUID
    // (not just ones surfaced by searchDecksForTournamentAction) and read
    // back a private deck's full card list via the submission snapshot.
    const { data: deck } = await admin
      .from("decks")
      .select("name, paragon, user_id, visibility")
      .eq("id", deckId)
      .maybeSingle();
    const isOwner = deck?.user_id === host.userId;
    const isAccessible = !!deck && (isOwner || deck.visibility !== "private");
    if (isAccessible && deck) {
      const { data: rows } = await admin
        .from("deck_cards")
        .select("card_name, card_set, card_img_file, quantity, zone")
        .eq("deck_id", deckId)
        .in("zone", ["main", "reserve"]);
      snapshot = {
        deckName: deck.name ?? "Untitled Deck",
        deckFormat: "",
        paragon: deck.paragon ?? null,
        cards: (rows ?? []).map((r: any) => ({
          name: r.card_name,
          set: r.card_set,
          imgFile: r.card_img_file ?? null,
          quantity: r.quantity,
          zone: r.zone,
        })),
      };
    }
  } else {
    const built = await buildDeckSubmission(admin, deckId, host.userId, format);
    if (built.success === true) {
      snapshot = built.snapshot;
      isLegal = built.isLegal;
      issues = built.issues;
    }
  }

  if (snapshot) {
    await admin.from("tournament_deck_submissions").upsert(
      {
        tournament_id: tournamentId,
        participant_id: participantId,
        deck_id: deckId,
        submitted_by: host.userId,
        source: "host",
        deck_snapshot: snapshot,
        is_legal: isLegal,
        deckcheck_issues: issues && issues.length > 0 ? issues : null,
      },
      { onConflict: "participant_id" }
    );
  }

  // The event's decklists are already public: this deck gets its public copy now (or the copy it had is
  // refreshed), instead of staying off the public page until an Unpublish and Publish.
  if (tournament?.decklists_published) {
    const synced = await publishDecklists(tournamentId, tournament.deck_format ?? "Other", participantId);
    return { success: true, publicCopyUpdated: synced.success && synced.failed === 0 };
  }

  return { success: true };
}

// ─── Detach deck from participant ───────────────────────────────────

export async function detachDeckFromParticipantAction(participantId: string) {
  const supabase = await createClient();

  // On a published event this deck has a public copy. It comes down before the link row does: once the row is
  // gone nothing points at the copy, and neither this action nor Unpublish could find it again. Published link
  // rows are publicly readable, so reading one proves nothing; requireHost does.
  const { data: link } = await supabase
    .from("tournament_decklists")
    .select("tournament_id, published_deck_id")
    .eq("participant_id", participantId)
    .maybeSingle();
  if (link?.published_deck_id) {
    const host = await requireHost(link.tournament_id);
    if (!host) return { success: false, error: "not_found" };
    if (!(await deletePublishedCopies([link.published_deck_id]))) {
      return { success: false, error: "public_copy_not_removed" };
    }
  }

  // Proof-of-delete: only when the user-scoped delete actually removed a row
  // (i.e. RLS let it through because the caller is the host) do we touch the
  // admin-only submissions table. Without this, any authenticated caller
  // could pass an arbitrary participantId and admin-delete someone else's
  // submission through this open server action.
  const { data, error } = await supabase
    .from("tournament_decklists")
    .delete()
    .eq("participant_id", participantId)
    .select("tournament_id");

  if (error) {
    console.error("Error detaching deck:", error);
    return { success: false, error: error.message };
  }

  if (!data || data.length === 0) {
    return { success: false, error: "not_found" };
  }

  const admin = getSupabaseAdmin();
  await admin.from("tournament_deck_submissions").delete().eq("participant_id", participantId);

  return { success: true };
}

// ─── Delete tournament ──────────────────────────────────────────────

/**
 * Deletes a tournament the caller hosts. A published tournament's public deck copies are deleted first: the
 * database removes the link rows with the tournament but leaves the copies, public and unreachable. If the
 * copies cannot be removed the tournament is kept, so the host can try again.
 */
export async function deleteTournamentAction(
  tournamentId: string
): Promise<{ success: boolean; error?: string }> {
  const host = await requireHost(tournamentId);
  if (!host) return { success: false, error: "not_found" };

  const supabase = await createClient();
  const { data: links, error: linksError } = await supabase
    .from("tournament_decklists")
    .select("published_deck_id")
    .eq("tournament_id", tournamentId)
    .not("published_deck_id", "is", null);
  if (linksError) return { success: false, error: linksError.message };

  const copyIds = (links ?? []).map((l: any) => l.published_deck_id).filter(Boolean);
  if (copyIds.length > 0 && !(await deletePublishedCopies(copyIds))) {
    return { success: false, error: "public_copies_not_removed" };
  }

  const { error } = await supabase.from("tournaments").delete().eq("id", tournamentId);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

// ─── QR join controls ────────────────────────────────────────────────

export async function setQrJoinEnabledAction(
  tournamentId: string,
  enabled: boolean
): Promise<{ success: boolean; code?: string | null; error?: string }> {
  const supabase = await createClient();

  if (enabled === false) {
    const { data, error } = await supabase
      .from("tournaments")
      .update({ code: null })
      .eq("id", tournamentId)
      .select("code")
      .maybeSingle();
    if (error) return { success: false, error: error.message };
    // RLS makes a non-host's update touch zero rows -> data comes back null
    // with no error. Treat that as "not found" (can't tell it apart from a
    // truly missing tournament, which is fine — same response either way).
    if (!data) return { success: false, error: "not_found" };
    return { success: true, code: null };
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateJoinCode();
    const { data, error } = await supabase
      .from("tournaments")
      .update({ code })
      .eq("id", tournamentId)
      .select("code")
      .maybeSingle();
    if (error) {
      if (error.code === "23505") continue; // code collision — try another
      return { success: false, error: error.message };
    }
    if (!data) return { success: false, error: "not_found" };
    return { success: true, code: data.code };
  }
  return { success: false, error: "code_generation_failed" };
}

export async function updateJoinSettingsAction(
  tournamentId: string,
  s: { requireDecklists: boolean }
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();

  // The decklist rule, read from the persisted event: with a format the list is
  // deck-checked; with none it is collected unchecked, except at an official
  // draft or sealed event, whose decks are built after joining.
  if (s.requireDecklists === true) {
    const { data } = await supabase
      .from("tournaments")
      .select("category, deck_format")
      .eq("id", tournamentId)
      .maybeSingle();
    if (!data) return { success: false, error: "not_found" };
    if (!canRequireDecklists(data.category, data.deck_format)) {
      return { success: false, error: "category_no_decklists" };
    }
  }

  const { error } = await supabase
    .from("tournaments")
    .update({ require_decklists: s.requireDecklists })
    .eq("id", tournamentId);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

/**
 * Sets an Unofficial event's format from the QR Join dialog. Tournament Settings owns the rest of the event's
 * identity; this is the one piece the dialog may change, and it goes through the plan Settings applies, so the
 * rules (the decklist invariant above all) live in one place. Refused once lists checked against the stored
 * format are on record: a change would leave their verdicts stale, which Settings warns about instead.
 */
export async function setUnofficialFormatAction(
  tournamentId: string,
  format: string
): Promise<{ success: boolean; deckFormat?: FormatId | "Other"; requireDecklists?: boolean; error?: string }> {
  if (format !== "Other" && !(FORMAT_IDS as string[]).includes(format)) {
    return { success: false, error: "invalid_format" };
  }
  const next = format as FormatId | "Other";

  const host = await requireHost(tournamentId);
  if (!host) return { success: false, error: "not_found" };

  const supabase = await createClient();
  const { data: row } = await supabase
    .from("tournaments")
    .select("name, tier, category, city, state, deck_format, max_score, round_length, require_decklists, created_at")
    .eq("id", tournamentId)
    .maybeSingle();
  if (!row) return { success: false, error: "not_found" };
  // An official category's format follows from the category, and only Settings changes that.
  if (row.category !== "Unofficial") return { success: false, error: "not_unofficial" };

  const current = normalizeTournamentFormat(row.deck_format) ?? "Other";
  if (current === next) {
    return { success: true, deckFormat: current, requireDecklists: row.require_decklists === true };
  }

  // Only lists with a deck check result have something to go stale. An Other event's lists were never checked,
  // and a list hand-attached before a format was picked has no result either, so a mis-pick can be undone.
  if (current !== "Other") {
    const { count } = await getSupabaseAdmin()
      .from("tournament_deck_submissions")
      .select("id", { count: "exact", head: true })
      .eq("tournament_id", tournamentId)
      .not("is_legal", "is", null);
    if ((count ?? 0) > 0) return { success: false, error: "decklists_submitted" };
  }

  // The category stays Unofficial, so nothing re-seeds; only the format and its decklist invariant move.
  const plan = planEventTypeChange(
    row,
    { tier: row.tier, category: "Unofficial", city: row.city, state: row.state, unofficialFormat: next },
    { maxScoreLocked: true }
  );
  const patch: { deck_format: FormatId | "Other"; require_decklists?: boolean } = { deck_format: plan.deck_format };
  if (plan.require_decklists !== undefined) patch.require_decklists = plan.require_decklists;

  const { data: saved, error } = await supabase
    .from("tournaments")
    .update(patch)
    .eq("id", tournamentId)
    .select("deck_format, require_decklists")
    .maybeSingle();
  if (error) return { success: false, error: error.message };
  if (!saved) return { success: false, error: "not_found" };
  return {
    success: true,
    deckFormat: normalizeTournamentFormat(saved.deck_format) ?? "Other",
    requireDecklists: saved.require_decklists === true,
  };
}

// ─── Final placements ────────────────────────────────────────────────
//
// participants.place is written in exactly one spot: here. Both a
// results-only publish (setResultsPublishedAction) and a decklist publish
// (publishTournamentDecklistsAction) need it computed and persisted, so it's
// factored out rather than duplicated.

async function persistFinalPlaces(tournamentId: string): Promise<Map<string, number>> {
  const supabase = await createClient();
  const placementMap = new Map<string, number>(); // participant_id → place

  const state = await buildStateFromSupabase(supabase, tournamentId);
  if (state) {
    const standings = computeFinalStandings(state);
    for (const placement of standings) {
      placementMap.set(placement.participantId, placement.place);
      await supabase
        .from("participants")
        .update({ place: placement.place })
        .eq("id", placement.participantId);
    }
    // Dropped players are excluded from `standings` per algorithm.md
    // ("no place value at all"). Clear any stale `place` left over from a
    // prior publish so the data accurately reflects their dropped status.
    await supabase
      .from("participants")
      .update({ place: null })
      .eq("tournament_id", tournamentId)
      .eq("dropped_out", true);
  }

  return placementMap;
}

/**
 * Re-run the final-placement save after a result is corrected on an ENDED
 * tournament, so participants.place and any already-published decklist
 * names ("Name - 2nd Place - …") follow the corrected standings. Uses the
 * same persistFinalPlaces + naming rule as publishing — never a second
 * implementation. No-op while the tournament is still running (placings
 * are only meaningful once it has ended).
 */
export async function refreshFinalPlacesAction(
  tournamentId: string
): Promise<{ success: boolean; renamed: number; error?: string }> {
  const supabase = await createClient();
  const { data: tournament } = await supabase
    .from("tournaments")
    .select("name, has_ended")
    .eq("id", tournamentId)
    .maybeSingle();
  if (!tournament?.has_ended) return { success: true, renamed: 0 };

  const placementMap = await persistFinalPlaces(tournamentId);

  // Published copies carry the place in their name; rename any that exist.
  const { data: rows, error } = await supabase
    .from("tournament_decklists")
    .select("participant_id, published_deck_id, participants!inner ( name )")
    .eq("tournament_id", tournamentId)
    .not("published_deck_id", "is", null);
  if (error) return { success: false, renamed: 0, error: error.message };

  const published = (rows ?? []) as any[];
  if (published.length === 0) return { success: true, renamed: 0 };

  // Copies are owned by the system user, so the rename goes through the
  // admin client — prove host authority first (same gate as publishing).
  const host = await requireHost(tournamentId);
  if (!host) return { success: false, renamed: 0, error: "Not the tournament host" };
  const admin = getSupabaseAdmin();

  let renamed = 0;
  for (const row of published) {
    const name = publishedDeckName(
      row.participants?.name || "Unknown",
      placementMap.get(row.participant_id),
      tournament.name
    );
    const { error: renameError } = await admin
      .from("decks")
      .update({ name })
      .eq("id", row.published_deck_id)
      .eq("user_id", REDEMPTIONCCG_USER_ID);
    if (!renameError) renamed += 1;
  }
  return { success: true, renamed };
}

// ─── Join stats ───────────────────────────────────────────────────────

export async function getJoinStatsAction(
  tournamentId: string
): Promise<{ success: boolean; joined: number; submitted: number; checked: number }> {
  const host = await requireHost(tournamentId);
  if (!host) return { success: false, joined: 0, submitted: 0, checked: 0 };

  const supabase = await createClient();
  const { count: joined } = await supabase
    .from("participants")
    .select("id", { count: "exact", head: true })
    .eq("tournament_id", tournamentId);

  const admin = getSupabaseAdmin();
  const { count: submitted } = await admin
    .from("tournament_deck_submissions")
    .select("id", { count: "exact", head: true })
    .eq("tournament_id", tournamentId);
  // The lists with a deck check result: the ones a format change would leave stale (the QR dialog's format lock).
  const { count: checked } = await admin
    .from("tournament_deck_submissions")
    .select("id", { count: "exact", head: true })
    .eq("tournament_id", tournamentId)
    .not("is_legal", "is", null);

  return { success: true, joined: joined ?? 0, submitted: submitted ?? 0, checked: checked ?? 0 };
}

// ─── Single submission (host review modal) ────────────────────────────

export async function getSubmissionAction(
  tournamentId: string,
  participantId: string
): Promise<{
  success: boolean;
  submission?: {
    snapshot: DeckSnapshot;
    isLegal: boolean | null;
    issues: DeckCheckIssue[];
    submittedAt: string;
    source: "player" | "host";
    submittedByUsername: string | null;
    /** The event's name and format, for the deck check PDF's heading and sheet. */
    eventName: string;
    eventFormat: string | null;
  };
  error?: string;
}> {
  // The host, or one of the event's judges (read-only). Everything below reads with the admin client, filtered on
  // this tournament, with the participant matched together with it.
  const access = await tournamentAccess(tournamentId);
  if (!access) return { success: false, error: "not_found" };

  const admin = getSupabaseAdmin();
  const { data: tournament } = await admin
    .from("tournaments")
    .select("name, deck_format")
    .eq("id", tournamentId)
    .maybeSingle();

  const { data: sub, error } = await admin
    .from("tournament_deck_submissions")
    .select("deck_snapshot, is_legal, deckcheck_issues, submitted_at, source, submitted_by")
    .eq("tournament_id", tournamentId)
    .eq("participant_id", participantId)
    .maybeSingle();

  if (error) return { success: false, error: error.message };
  if (!sub) return { success: false, error: "not_found" };

  // Whose account submitted links a player's typed name to a site account: the host's to know, not a judge's.
  let submittedByUsername: string | null = null;
  if (sub.submitted_by && access.role === "host") {
    const { data: profile } = await admin
      .from("profiles")
      .select("username")
      .eq("id", sub.submitted_by)
      .maybeSingle();
    submittedByUsername = profile?.username ?? null;
  }

  return {
    success: true,
    submission: {
      snapshot: sub.deck_snapshot as DeckSnapshot,
      isLegal: sub.is_legal,
      issues: (sub.deckcheck_issues as DeckCheckIssue[] | null) ?? [],
      submittedAt: sub.submitted_at,
      source: sub.source,
      submittedByUsername,
      eventName: tournament?.name ?? "",
      eventFormat: tournament?.deck_format ?? null,
    },
  };
}

// ─── Host corrects a submitted list ──────────────────────────────────

/**
 * Replaces the cards of a participant's submitted list with the host's corrected copy. Allowed at any point in
 * the event, as attach and detach are, and saved whatever the deck check says: the verdict is recorded, not
 * enforced. The row is marked as the host's from then on, so the roster shows who last changed it.
 */
export async function updateSubmissionAsHostAction(
  tournamentId: string,
  participantId: string,
  cards: unknown
): Promise<{
  success: boolean;
  isLegal?: boolean | null;
  issues?: DeckCheckIssue[];
  /** Only on an event whose decklists are published: whether the public copy now shows the saved list. */
  publicCopyUpdated?: boolean;
  error?: string;
}> {
  const host = await requireHost(tournamentId);
  if (!host) return { success: false, error: "not_found" };

  const cleaned = cleanSnapshotCards(cards);
  if (!cleaned) return { success: false, error: "invalid_cards" };

  const admin = getSupabaseAdmin();
  // Matched on both ids: requireHost proves the caller hosts tournamentId, not that the participant is in it.
  const { data: sub } = await admin
    .from("tournament_deck_submissions")
    .select("id, deck_snapshot")
    .eq("tournament_id", tournamentId)
    .eq("participant_id", participantId)
    .maybeSingle();
  if (!sub) return { success: false, error: "not_found" };

  const supabase = await createClient();
  const { data: tournament } = await supabase
    .from("tournaments")
    .select("deck_format, decklists_published")
    .eq("id", tournamentId)
    .maybeSingle();
  const format = normalizeTournamentFormat(tournament?.deck_format);
  // No declared format: there is nothing to check against, so the list is saved without a verdict.
  const before = sub.deck_snapshot as DeckSnapshot;
  const verdict =
    format === null || format === "Other" ? null : await checkSnapshotCards(cleaned, format, before?.paragon);

  const { error } = await admin
    .from("tournament_deck_submissions")
    .update({
      deck_snapshot: {
        deckName: before?.deckName ?? "Deck",
        deckFormat: before?.deckFormat ?? "",
        paragon: before?.paragon,
        cards: cleaned,
      },
      is_legal: verdict ? verdict.isLegal : null,
      deckcheck_issues: verdict && verdict.issues.length > 0 ? verdict.issues : null,
      submitted_by: host.userId,
      source: "host",
      submitted_at: new Date().toISOString(),
    })
    .eq("id", sub.id);
  if (error) return { success: false, error: error.message };

  const saved = { success: true, isLegal: verdict ? verdict.isLegal : null, issues: verdict?.issues ?? [] };
  // The event's decklists are already public: the public copy takes the corrected list too.
  if (tournament?.decklists_published) {
    const synced = await publishDecklists(tournamentId, tournament.deck_format ?? "Other", participantId);
    return { ...saved, publicCopyUpdated: synced.success && synced.failed === 0 };
  }
  return saved;
}

// ─── Remove participant (with optional rejoin block) ───────────────────

export async function removeParticipantWithBlockAction(
  tournamentId: string,
  participantId: string,
  block: boolean
): Promise<{ success: boolean; error?: string }> {
  const host = await requireHost(tournamentId);
  if (!host) return { success: false, error: "not_found" };

  const admin = getSupabaseAdmin();
  const { data: participant } = await admin
    .from("participants")
    .select("user_id")
    .eq("id", participantId)
    .eq("tournament_id", tournamentId)
    .maybeSingle();

  const supabase = await createClient();
  const { error } = await supabase
    .from("participants")
    .delete()
    .eq("id", participantId)
    .eq("tournament_id", tournamentId);

  if (error) return { success: false, error: error.message };

  if (block === true && participant?.user_id != null) {
    await admin
      .from("tournament_join_blocks")
      .upsert(
        { tournament_id: tournamentId, user_id: participant.user_id },
        { onConflict: "tournament_id,user_id", ignoreDuplicates: true }
      );
  }

  return { success: true };
}

// ─── Recheck all submissions against current format ────────────────────

export async function recheckAllSubmissionsAction(
  tournamentId: string
): Promise<{ success: boolean; rechecked: number; nowIllegal: number; error?: string }> {
  const host = await requireHost(tournamentId);
  if (!host) return { success: false, rechecked: 0, nowIllegal: 0, error: "not_found" };

  const supabase = await createClient();
  const { data: tournament } = await supabase
    .from("tournaments")
    .select("deck_format")
    .eq("id", tournamentId)
    .maybeSingle();

  const format = normalizeTournamentFormat(tournament?.deck_format);
  if (format === null || format === "Other") {
    // No declared format -> a legality verdict is meaningless (same rule as
    // host-attach). Nothing to recheck.
    return { success: false, rechecked: 0, nowIllegal: 0, error: "format_required" };
  }

  const admin = getSupabaseAdmin();
  const { data: subs, error } = await admin
    .from("tournament_deck_submissions")
    .select("id, deck_snapshot, is_legal")
    .eq("tournament_id", tournamentId);

  if (error) return { success: false, rechecked: 0, nowIllegal: 0, error: error.message };

  let rechecked = 0;
  let nowIllegal = 0;

  for (const sub of subs ?? []) {
    const snapshot = sub.deck_snapshot as DeckSnapshot;
    const toCheckCard = (c: DeckSnapshot["cards"][number]): DeckCheckCard => ({
      name: c.name,
      set: c.set,
      quantity: c.quantity,
      imgFile: c.imgFile ?? undefined,
    });
    const main = snapshot.cards.filter((c) => c.zone === "main").map(toCheckCard);
    const reserve = snapshot.cards.filter((c) => c.zone === "reserve").map(toCheckCard);
    const result = await checkDeck(main, reserve, format, snapshot.paragon);

    if (sub.is_legal === true && result.valid === false) nowIllegal++;

    await admin
      .from("tournament_deck_submissions")
      .update({
        is_legal: result.valid,
        deckcheck_issues: result.issues.length > 0 ? result.issues : null,
      })
      .eq("id", sub.id);

    rechecked++;
  }

  return { success: true, rechecked, nowIllegal };
}

// ─── Publish / unpublish results ────────────────────────────────────────

export async function setResultsPublishedAction(
  tournamentId: string,
  published: boolean
): Promise<{ success: boolean; error?: string }> {
  // A non-host's update matched no rows and still reported success.
  if (!(await requireHost(tournamentId))) return { success: false, error: "not_found" };

  if (published === true) {
    // Results page shows the Place column — compute + persist it here since
    // this path may run without ever publishing decklists.
    await persistFinalPlaces(tournamentId);
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("tournaments")
    .update({ results_published: published })
    .eq("id", tournamentId);

  if (error) return { success: false, error: error.message };
  return { success: true };
}

// ─── Publish all decklists ──────────────────────────────────────────

export async function publishTournamentDecklistsAction(
  tournamentId: string,
  deckFormat: string
) {
  // First, before any read: past the tournament read, publishDecklists reads players' private decks with the
  // admin client. Keep this ahead of any SELECT policy on tournaments or tournament_decklists ever being widened.
  if (!(await requireHost(tournamentId))) return { success: false, error: "not_found" };
  return publishDecklists(tournamentId, deckFormat);
}

/**
 * Makes the public copies match the decks on record, player by player: a copy that exists is refreshed where
 * it is (its address keeps working), a missing one is made. `published` and `failed` say how many attached
 * decks ended with and without a current public copy.
 *
 * With `onlyParticipantId` it does this for one player on an event that is already published, after the host
 * attached or corrected that player's deck. Placings were saved when the event was published, so they are
 * read, not recomputed, and the tournament row is left alone.
 */
async function publishDecklists(
  tournamentId: string,
  deckFormat: string,
  onlyParticipantId?: string
): Promise<{ success: boolean; error?: string; published?: number; failed?: number }> {
  const supabase = await createClient();
  const admin = getSupabaseAdmin();

  // Get tournament name for the deck copies
  const { data: tournament, error: tournError } = await supabase
    .from("tournaments")
    .select("name")
    .eq("id", tournamentId)
    .single();

  if (tournError || !tournament) {
    return { success: false, error: "Tournament not found" };
  }

  // Get all decklists with participant names
  let decklistQuery = supabase
    .from("tournament_decklists")
    .select(`
      id,
      deck_id,
      published_deck_id,
      participant_id,
      participants!inner ( name, place )
    `)
    .eq("tournament_id", tournamentId);
  if (onlyParticipantId) decklistQuery = decklistQuery.eq("participant_id", onlyParticipantId);
  const { data: decklists, error: fetchError } = await decklistQuery;

  if (fetchError) {
    console.error("Error fetching decklists:", fetchError);
    return { success: false, error: fetchError.message };
  }

  if (!decklists || decklists.length === 0) {
    return { success: false, error: "No decklists to publish" };
  }

  // Calculate and persist placements first.
  // Uses the pure standings module so head-to-head tiebreakers are applied
  // (previous code only sorted by match_points then differential, which missed
  // the head-to-head step required by algorithm.md).
  const placementMap = onlyParticipantId
    ? new Map<string, number>()
    : await persistFinalPlaces(tournamentId);

  // Submissions live in a default-deny table — admin client, so authority
  // must be proven first. The tournament read above already proved it (RLS
  // returned a row), but re-check explicitly right at the point of admin
  // access so the gate is obvious and doesn't rely on code above staying put.
  const host = await requireHost(tournamentId);
  const submissionMap = new Map<string, any>();
  if (host) {
    const { data: subs } = await admin
      .from("tournament_deck_submissions")
      .select("participant_id, deck_id, deck_snapshot, is_legal, deckcheck_issues")
      .eq("tournament_id", tournamentId);
    for (const s of subs ?? []) {
      submissionMap.set(s.participant_id, s);
    }
  }

  let published = 0;
  let failed = 0;

  for (const dl of decklists as any[]) {
    const participantName = dl.participants?.name || "Unknown";
    const submission = submissionMap.get(dl.participant_id);

    // Snapshot-first: a submission is an immutable record of what the
    // player/host actually entered, and survives the live deck being
    // deleted or edited. Carry is_legal/deckcheck_issues forward so PDF
    // generation on the published copy renders the legal/illegal seal.
    // (Note: the published deck's `name` is always participant + place +
    // tournament name, below — never the original/snapshot deck name, same
    // as the pre-existing behavior.)
    let deckMeta: {
      description: string | null;
      format: string | null;
      paragon: string | null;
      preview_card_1: string | null;
      preview_card_2: string | null;
      card_count: number;
      is_legal: boolean | null;
      deckcheck_issues: unknown;
    };
    let cardsToInsert: {
      card_name: string;
      card_set: string | null;
      card_img_file: string | null;
      quantity: number;
      zone: string;
    }[];

    if (submission) {
      const snapshot = submission.deck_snapshot as DeckSnapshot;
      const [derived1, derived2] = derivePreviewCards(snapshot.cards);
      // A player can hand-pick their deck's cover art, and that choice lives on
      // the deck row, not in the snapshot. Host attaches write a submission row
      // too, so this branch handles nearly every publish — reading the original
      // deck here is what keeps a deliberate cover from being silently replaced
      // by a derived one. Falls back to derived when the deck is gone.
      let chosen1: string | null = null;
      let chosen2: string | null = null;
      if (dl.deck_id !== null) {
        const { data: orig } = await admin
          .from("decks")
          .select("preview_card_1, preview_card_2, user_id, visibility")
          .eq("id", dl.deck_id)
          .maybeSingle();
        // The link row's deck_id is the host's to write, so it can point at any deck. A private deck's cover is
        // used only when it is the host's own or the deck this list was submitted from: kept or dropped below,
        // it would otherwise tell the host which cards someone else's private deck shows.
        const coverReadable =
          !!orig &&
          (orig.visibility !== "private" || orig.user_id === host?.userId || dl.deck_id === submission.deck_id);
        // A cover the submitted list doesn't hold (added to the deck after it was submitted) is dropped.
        const inSnapshot = (file: string | null | undefined) =>
          file && coverChoices(snapshot.cards, (c) => c.imgFile).some((c) => c.imgFile === file) ? file : null;
        if (coverReadable) {
          chosen1 = inSnapshot(orig.preview_card_1);
          chosen2 = inSnapshot(orig.preview_card_2);
        }
      }
      // An empty slot takes a derived cover the other slot isn't showing.
      const cover1 = chosen1 ?? [derived1, derived2].find((f) => f && f !== chosen2) ?? null;
      const cover2 = chosen2 ?? [derived2, derived1].find((f) => f && f !== cover1) ?? null;
      deckMeta = {
        description: null,
        format: snapshot.deckFormat || null,
        paragon: snapshot.paragon ?? null,
        // Never null: a published copy with no cover renders as a blank tile on
        // the community decks page, which is the bug this replaced.
        preview_card_1: cover1,
        preview_card_2: cover2,
        // Main deck only — matches how `decks.card_count` is written everywhere
        // else (see saveDeckAction); counting reserve here inflated the count
        // on every published copy.
        card_count: snapshot.cards.reduce((n, c) => (c.zone === "main" ? n + c.quantity : n), 0),
        is_legal: submission.is_legal ?? null,
        deckcheck_issues: submission.deckcheck_issues ?? null,
      };
      cardsToInsert = snapshot.cards.map((c) => ({
        card_name: c.name,
        card_set: c.set || null,
        card_img_file: c.imgFile || null,
        quantity: c.quantity,
        zone: c.zone,
      }));
    } else if (dl.deck_id !== null) {
      // Fetch original deck metadata.
      const { data: origDeck } = await admin
        .from("decks")
        .select("name, description, format, paragon, preview_card_1, preview_card_2, card_count, is_legal, deckcheck_issues, user_id, visibility")
        .eq("id", dl.deck_id)
        .single();

      if (!origDeck) {
        failed += 1;
        continue;
      }
      // This read bypasses RLS: never copy someone else's private deck into a public one. (An attach made
      // before attachDeckToParticipantAction checked access, or a deck made private since, lands here.)
      if (origDeck.visibility === "private" && origDeck.user_id !== host?.userId) {
        failed += 1;
        continue;
      }

      // Fetch original deck cards. Maybeboard rows are excluded from the
      // tournament submission — only main + reserve get published.
      const { data: origCards } = await admin
        .from("deck_cards")
        .select("card_name, card_set, card_img_file, quantity, zone")
        .eq("deck_id", dl.deck_id)
        .in("zone", ["main", "reserve"]);

      deckMeta = {
        description: origDeck.description || null,
        format: origDeck.format,
        paragon: origDeck.paragon || null,
        preview_card_1: origDeck.preview_card_1 || null,
        preview_card_2: origDeck.preview_card_2 || null,
        card_count: origDeck.card_count || 0,
        is_legal: origDeck.is_legal ?? null,
        deckcheck_issues: origDeck.deckcheck_issues ?? null,
      };
      cardsToInsert = (origCards ?? []).map((c: any) => ({
        card_name: c.card_name,
        card_set: c.card_set || null,
        card_img_file: c.card_img_file || null,
        quantity: c.quantity,
        zone: c.zone,
      }));
    } else {
      // Neither a submission snapshot nor a live deck (deck was deleted and
      // this participant never submitted through the join flow) — nothing
      // to publish for this participant.
      console.warn(
        `publishTournamentDecklistsAction: participant ${dl.participant_id} has neither a submission nor a live deck; skipping.`
      );
      failed += 1;
      continue;
    }

    const copyFields = {
      name: publishedDeckName(
        participantName,
        onlyParticipantId
          ? dl.participants?.place ?? undefined
          : placementMap.get(dl.participant_id),
        tournament.name
      ),
      description: deckMeta.description,
      format: deckFormat !== "Other" ? deckFormat : deckMeta.format,
      paragon: deckMeta.paragon,
      preview_card_1: deckMeta.preview_card_1,
      preview_card_2: deckMeta.preview_card_2,
      card_count: deckMeta.card_count,
      visibility: "public",
      is_legal: deckMeta.is_legal,
      deckcheck_issues: deckMeta.deckcheck_issues,
    };

    // A copy from an earlier publish is refreshed where it is, so its address keeps working. Only a copy that
    // is really gone is made again: after a failed refresh the old copy stays the one the event points at,
    // rather than a second public copy appearing beside it.
    let copyId: string | null = null;
    if (dl.published_deck_id) {
      const { data: kept, error: refreshError } = await admin
        .from("decks")
        .update(copyFields)
        .eq("id", dl.published_deck_id)
        .eq("user_id", REDEMPTIONCCG_USER_ID)
        .select("id")
        .maybeSingle();
      if (refreshError) {
        console.error("Error refreshing deck copy:", refreshError);
        failed += 1;
        continue;
      }
      if (kept) {
        copyId = kept.id;
        const { error: clearError } = await admin.from("deck_cards").delete().eq("deck_id", copyId);
        if (clearError) {
          console.error("Error clearing deck copy cards:", clearError);
          failed += 1;
          continue;
        }
      }
    }

    if (!copyId) {
      // Create copy owned by RedemptionCCG.app
      const { data: newDeck, error: createError } = await admin
        .from("decks")
        .insert({ user_id: REDEMPTIONCCG_USER_ID, ...copyFields })
        .select("id")
        .single();

      if (createError || !newDeck) {
        console.error("Error creating deck copy:", createError);
        failed += 1;
        continue;
      }
      copyId = newDeck.id;

      // Store published copy ID separately — deck_id stays as the user's original.
      // Before the cards, so a copy whose cards then fail is still one Unpublish can find. A copy the event
      // cannot point at is taken straight back down: nothing could ever find it again.
      const { error: linkError } = await admin
        .from("tournament_decklists")
        .update({ published_deck_id: copyId })
        .eq("id", dl.id);
      if (linkError) {
        console.error("Error linking deck copy:", linkError);
        await deletePublishedCopies([copyId]);
        failed += 1;
        continue;
      }
    }

    // Copy cards to the copy
    if (cardsToInsert.length > 0) {
      const cardRows = cardsToInsert.map((c) => ({
        deck_id: copyId,
        ...c,
      }));

      const { error: cardsError } = await admin.from("deck_cards").insert(cardRows);
      if (cardsError) {
        console.error("Error writing deck copy cards:", cardsError);
        failed += 1;
        continue;
      }
    }
    published += 1;
  }

  if (onlyParticipantId) return { success: true, published, failed };

  // Mark tournament as published with format
  const { error: updateError } = await supabase
    .from("tournaments")
    .update({
      decklists_published: true,
      deck_format: deckFormat,
    })
    .eq("id", tournamentId);

  if (updateError) {
    console.error("Error publishing tournament:", updateError);
    return { success: false, error: updateError.message };
  }

  return { success: true, published, failed };
}

// ─── Unpublish decklists ────────────────────────────────────────────

export async function unpublishTournamentDecklistsAction(tournamentId: string) {
  // First, before any read: the deletes below use the admin client, and the link rows are read with the caller's
  // client, so a wider SELECT policy would otherwise let anyone take an event's public decklists down.
  if (!(await requireHost(tournamentId))) return { success: false, error: "not_found" };

  const supabase = await createClient();
  const admin = getSupabaseAdmin();

  // Find published copy IDs
  const { data: tdRows } = await supabase
    .from("tournament_decklists")
    .select("id, published_deck_id")
    .eq("tournament_id", tournamentId);

  const publishedDeckIds = (tdRows || [])
    .map((r: any) => r.published_deck_id)
    .filter(Boolean);

  // Delete the published copies (cards first for FK constraint)
  if (publishedDeckIds.length > 0) {
    await admin
      .from("deck_cards")
      .delete()
      .in("deck_id", publishedDeckIds);

    // Clear the published_deck_id references before deleting decks
    await admin
      .from("tournament_decklists")
      .update({ published_deck_id: null })
      .eq("tournament_id", tournamentId);

    await admin
      .from("decks")
      .delete()
      .in("id", publishedDeckIds)
      .eq("user_id", REDEMPTIONCCG_USER_ID);
  }

  // Toggle the tournament flag — deck_id links to original decks are untouched
  const { error } = await supabase
    .from("tournaments")
    .update({ decklists_published: false })
    .eq("id", tournamentId);

  if (error) {
    console.error("Error unpublishing:", error);
    return { success: false, error: error.message };
  }

  return { success: true };
}
