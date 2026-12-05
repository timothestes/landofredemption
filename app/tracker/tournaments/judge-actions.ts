"use server";

// Tournament judges: read-only access to one event's submitted decklists.
// Design: docs/superpowers/specs/2026-12-05-tournament-judges-design.md
//
// Every action proves who the caller is with tournamentAccess before anything
// else, then reads with the admin client filtered on that proven tournament.
// The only writes a judge can cause are to their own tournament_judges row:
// the acceptance stamp in getJudgeViewAction, and its deletion when they leave.
// This file exports the actions and nothing else.

import { createClient } from "@/utils/supabase/server";
import { getSupabaseAdmin } from "@/lib/pricing/supabase-admin";
import { getFormatDef, normalizeTournamentFormat } from "@/lib/formats";
import { tournamentAccess } from "@/lib/tournament/access";
import {
  MAX_JUDGES,
  isUuid,
  normalizeJudgeUsername,
  orderJudgePlayers,
  pickProfileByUsername,
  usernameLikePattern,
  type JudgePlayer,
  type JudgeRow,
  type JudgeView,
  type JudgingEvent,
} from "@/lib/tournament/judges";
import type { DeckSnapshot } from "@/lib/tournament/deckSubmission";

/** The label lists are checked against; null when the event has no format of its own. */
function formatLabel(deckFormat: string | null | undefined): string | null {
  const format = normalizeTournamentFormat(deckFormat);
  return format === null || format === "Other" ? null : getFormatDef(format).label;
}

// ─── The judge page ───────────────────────────────────────────────────

export async function getJudgeViewAction(
  tournamentId: string,
): Promise<{ success: boolean; error?: string; view?: JudgeView }> {
  const access = await tournamentAccess(tournamentId);
  if (!access) return { success: false, error: "not_found" };

  const admin = getSupabaseAdmin();
  const [tournamentRes, peopleRes, subsRes] = await Promise.all([
    admin
      .from("tournaments")
      .select("name, category, deck_format, has_started, has_ended, current_round, n_rounds")
      .eq("id", tournamentId)
      .maybeSingle(),
    admin.from("participants").select("id, name, dropped_out").eq("tournament_id", tournamentId),
    admin
      .from("tournament_deck_submissions")
      .select("participant_id, deck_snapshot, is_legal")
      .eq("tournament_id", tournamentId),
  ]);
  if (tournamentRes.error || peopleRes.error || subsRes.error) return { success: false, error: "load_failed" };
  const t = tournamentRes.data;
  if (!t) return { success: false, error: "not_found" };

  // Each snapshot is summarized here and never sent: name, main-deck count (as loadTournamentDecklistsAction
  // counts it) and the verdict on record. The full list comes one player at a time from getSubmissionAction.
  const lists = new Map<string, JudgePlayer["list"]>();
  for (const s of subsRes.data ?? []) {
    const snapshot = s.deck_snapshot as DeckSnapshot | null;
    const cards = Array.isArray(snapshot?.cards) ? snapshot.cards : [];
    lists.set(s.participant_id, {
      deckName: snapshot?.deckName || "Deck",
      mainCount: cards.reduce((n, c) => (c.zone === "main" ? n + c.quantity : n), 0),
      isLegal: s.is_legal ?? null,
    });
  }
  const players = orderJudgePlayers(
    (peopleRes.data ?? []).map((p: any) => ({
      participantId: p.id,
      name: p.name || "Unnamed player",
      dropped: p.dropped_out === true,
      list: lists.get(p.id) ?? null,
    })),
  );

  // The judge has opened the link: the event goes on their Judging list. Their own row, once. A failure is left
  // for the next load to retry; it doesn't keep the judge from the lists.
  if (access.role === "judge" && !access.accepted) {
    await admin
      .from("tournament_judges")
      .update({ accepted_at: new Date().toISOString() })
      .eq("tournament_id", tournamentId)
      .eq("user_id", access.userId)
      .is("accepted_at", null);
  }

  return {
    success: true,
    view: {
      viewer: access.role,
      event: {
        name: t.name ?? "",
        formatLabel: formatLabel(t.deck_format),
        hasStarted: t.has_started === true,
        hasEnded: t.has_ended === true,
        currentRound: t.current_round ?? null,
        nRounds: t.n_rounds ?? null,
      },
      players,
    },
  };
}

// ─── The host's Judges panel ──────────────────────────────────────────

export async function listJudgesAction(
  tournamentId: string,
): Promise<{ success: boolean; error?: string; judges: JudgeRow[] }> {
  const access = await tournamentAccess(tournamentId);
  if (access?.role !== "host") return { success: false, error: "not_found", judges: [] };

  const admin = getSupabaseAdmin();
  const { data: rows, error } = await admin
    .from("tournament_judges")
    .select("user_id, accepted_at, created_at")
    .eq("tournament_id", tournamentId)
    .order("created_at", { ascending: true });
  if (error) return { success: false, error: "load_failed", judges: [] };
  const ids = (rows ?? []).map((r: any) => r.user_id as string);
  if (ids.length === 0) return { success: true, judges: [] };

  // Profiles are readable by everyone, so the caller's own client.
  const supabase = await createClient();
  const [profilesRes, playingRes] = await Promise.all([
    supabase.from("profiles").select("id, username").in("id", ids),
    admin.from("participants").select("user_id").eq("tournament_id", tournamentId).in("user_id", ids),
  ]);
  if (profilesRes.error || playingRes.error) return { success: false, error: "load_failed", judges: [] };
  const usernames = new Map((profilesRes.data ?? []).map((p: any) => [p.id as string, (p.username as string) ?? null]));
  const playing = new Set((playingRes.data ?? []).map((p: any) => p.user_id as string));

  return {
    success: true,
    judges: (rows ?? []).map((r: any) => ({
      userId: r.user_id,
      username: usernames.get(r.user_id) ?? null,
      isPlayer: playing.has(r.user_id),
      accepted: r.accepted_at != null,
    })),
  };
}

/**
 * Adds a judge by site username, matched ignoring case. A player in this event is not added until the host
 * confirms (`allowPlayer`). Errors: not_found, user_not_found, is_host, too_many_judges, is_player, failed.
 */
export async function addJudgeAction(
  tournamentId: string,
  username: string,
  options?: { allowPlayer?: boolean },
): Promise<{ success: boolean; error?: string; username?: string; judge?: JudgeRow }> {
  const access = await tournamentAccess(tournamentId);
  if (access?.role !== "host") return { success: false, error: "not_found" };

  const name = normalizeJudgeUsername(username);
  if (!name) return { success: false, error: "user_not_found" };

  // Profiles are readable by everyone, so the caller's own client: the lookup sees nothing the host couldn't
  // already. The pick, not the pattern, makes the match exact.
  const supabase = await createClient();
  const { data: candidates, error: lookupError } = await supabase
    .from("profiles")
    .select("id, username")
    .ilike("username", usernameLikePattern(name))
    .limit(2);
  if (lookupError) return { success: false, error: "failed" };
  const profile = pickProfileByUsername(name, (candidates ?? []) as { id: string; username: string | null }[]);
  if (!profile) return { success: false, error: "user_not_found" };
  if (profile.id === access.userId) return { success: false, error: "is_host" };

  const admin = getSupabaseAdmin();
  const [existingRes, countRes, playingRes] = await Promise.all([
    admin
      .from("tournament_judges")
      .select("accepted_at")
      .eq("tournament_id", tournamentId)
      .eq("user_id", profile.id)
      .maybeSingle(),
    admin.from("tournament_judges").select("user_id", { count: "exact", head: true }).eq("tournament_id", tournamentId),
    admin.from("participants").select("id").eq("tournament_id", tournamentId).eq("user_id", profile.id).limit(1),
  ]);
  if (existingRes.error || countRes.error || playingRes.error) return { success: false, error: "failed" };

  const isPlayer = (playingRes.data ?? []).length > 0;
  const judge = (accepted: boolean): JudgeRow => ({ userId: profile.id, username: profile.username, isPlayer, accepted });

  if (existingRes.data) return { success: true, judge: judge(existingRes.data.accepted_at != null) };
  // Count, then insert: N adds running in parallel can each pass the check and exceed the cap by up to N-1.
  // Acceptable: only the host can add, and a trigger would be the strict version.
  if ((countRes.count ?? 0) >= MAX_JUDGES) return { success: false, error: "too_many_judges" };
  if (isPlayer && options?.allowPlayer !== true) {
    return { success: false, error: "is_player", username: profile.username ?? name };
  }

  const { error } = await admin
    .from("tournament_judges")
    .upsert(
      { tournament_id: tournamentId, user_id: profile.id, added_by: access.userId },
      { onConflict: "tournament_id,user_id", ignoreDuplicates: true },
    );
  if (error) return { success: false, error: "failed" };
  return { success: true, judge: judge(false) };
}

export async function removeJudgeAction(
  tournamentId: string,
  userId: string,
): Promise<{ success: boolean; error?: string }> {
  if (!isUuid(userId)) return { success: false, error: "not_found" };
  const access = await tournamentAccess(tournamentId);
  if (access?.role !== "host") return { success: false, error: "not_found" };

  const { error } = await getSupabaseAdmin()
    .from("tournament_judges")
    .delete()
    .eq("tournament_id", tournamentId)
    .eq("user_id", userId);
  return error ? { success: false, error: "failed" } : { success: true };
}

// ─── The judge's own rows ─────────────────────────────────────────────

/** Events the caller judges and has opened, newest first. Each row is itself the proof. */
export async function listJudgingAction(): Promise<{ success: boolean; events: JudgingEvent[] }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: true, events: [] };

  const admin = getSupabaseAdmin();
  const { data: rows, error } = await admin
    .from("tournament_judges")
    .select("tournament_id")
    .eq("user_id", user.id)
    .not("accepted_at", "is", null);
  if (error) return { success: false, events: [] };
  const ids = (rows ?? []).map((r: any) => r.tournament_id as string);
  if (ids.length === 0) return { success: true, events: [] };

  const { data: events, error: eventsError } = await admin
    .from("tournaments")
    .select("id, name, category, deck_format, has_started, has_ended, current_round, n_rounds, created_at")
    .in("id", ids)
    .order("created_at", { ascending: false });
  if (eventsError) return { success: false, events: [] };

  return {
    success: true,
    events: (events ?? []).map((t: any) => ({
      id: t.id,
      name: t.name ?? "",
      typeLabel: t.category || formatLabel(t.deck_format),
      hasStarted: t.has_started === true,
      hasEnded: t.has_ended === true,
      currentRound: t.current_round ?? null,
      nRounds: t.n_rounds ?? null,
    })),
  };
}

/** The caller stops judging one event: their own row is deleted, nothing else. */
export async function leaveJudgingAction(tournamentId: string): Promise<{ success: boolean; error?: string }> {
  if (!isUuid(tournamentId)) return { success: false, error: "not_found" };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: false, error: "not_found" };

  const { error } = await getSupabaseAdmin()
    .from("tournament_judges")
    .delete()
    .eq("tournament_id", tournamentId)
    .eq("user_id", user.id);
  return error ? { success: false, error: "failed" } : { success: true };
}
