"use server";

// Tournament judges: read-only access to one event's submitted decklists.
// Design: docs/superpowers/specs/2026-12-05-tournament-judges-design.md, and
// 2026-12-06-judge-invites-design.md for the invite link.
//
// Every action proves who the caller is with tournamentAccess before anything
// else, then reads with the admin client filtered on that proven tournament.
// The only writes a judge can cause are to their own tournament_judges row:
// the acceptance stamp in getJudgeViewAction, and its deletion when they leave.
// This file exports the actions and nothing else.

import { createClient } from "@/utils/supabase/server";
import { getSupabaseAdmin } from "@/lib/pricing/supabase-admin";
import { getFormatDef, normalizeTournamentFormat } from "@/lib/formats";
import { resolveTournamentAccess, tournamentAccess } from "@/lib/tournament/access";
import { newInviteToken } from "@/lib/tournament/judgeInviteTokens";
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

/**
 * Errors: not_found; and for a judge who joined by link and isn't let in yet, not_started (lists open at the
 * start) or playing (they hold a seat in the event).
 */
export async function getJudgeViewAction(
  tournamentId: string,
): Promise<{ success: boolean; error?: string; view?: JudgeView }> {
  const { access, refused } = await resolveTournamentAccess(tournamentId);
  if (!access) return { success: false, error: refused ?? "not_found" };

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

export async function listJudgesAction(tournamentId: string): Promise<{
  success: boolean;
  error?: string;
  judges: JudgeRow[];
  /** The event's invite link token, or null when there is no link. Host only. */
  linkToken: string | null;
  /** Until the start, judges who joined by link wait for the lists unless the host lets them in. */
  eventStarted: boolean;
  eventEnded: boolean;
}> {
  const refused = (error: string) => ({
    success: false,
    error,
    judges: [],
    linkToken: null,
    eventStarted: false,
    eventEnded: false,
  });
  const access = await tournamentAccess(tournamentId);
  if (access?.role !== "host") return refused("not_found");

  // The link and the end state are read before the no-judges return: an event with a link and no judges yet
  // still shows its link.
  const admin = getSupabaseAdmin();
  const [judgesRes, linkRes, eventRes] = await Promise.all([
    admin
      .from("tournament_judges")
      .select("user_id, accepted_at, created_at, via_link")
      .eq("tournament_id", tournamentId)
      .order("created_at", { ascending: true }),
    admin.from("tournament_judge_links").select("token").eq("tournament_id", tournamentId).maybeSingle(),
    admin.from("tournaments").select("has_started, has_ended").eq("id", tournamentId).maybeSingle(),
  ]);
  if (judgesRes.error || linkRes.error || eventRes.error) return refused("load_failed");
  const rows = judgesRes.data ?? [];
  const linkToken: string | null = linkRes.data?.token ?? null;
  const eventStarted = eventRes.data?.has_started === true;
  const eventEnded = eventRes.data?.has_ended === true;
  const ids = rows.map((r: any) => r.user_id as string);
  if (ids.length === 0) return { success: true, judges: [], linkToken, eventStarted, eventEnded };

  // Profiles are readable by everyone, so the caller's own client.
  const supabase = await createClient();
  const [profilesRes, playingRes] = await Promise.all([
    supabase.from("profiles").select("id, username").in("id", ids),
    admin.from("participants").select("user_id").eq("tournament_id", tournamentId).in("user_id", ids),
  ]);
  if (profilesRes.error || playingRes.error) return refused("load_failed");
  const usernames = new Map((profilesRes.data ?? []).map((p: any) => [p.id as string, (p.username as string) ?? null]));
  const playing = new Set((playingRes.data ?? []).map((p: any) => p.user_id as string));

  return {
    success: true,
    judges: rows.map((r: any) => ({
      userId: r.user_id,
      username: usernames.get(r.user_id) ?? null,
      isPlayer: playing.has(r.user_id),
      accepted: r.accepted_at != null,
      viaLink: r.via_link === true,
    })),
    linkToken,
    eventStarted,
    eventEnded,
  };
}

/** Any successful add lifts a removal's block on the invite link. A failure only keeps them off the link. */
async function clearJudgeBlock(tournamentId: string, userId: string): Promise<void> {
  await getSupabaseAdmin()
    .from("tournament_judge_blocks")
    .delete()
    .eq("tournament_id", tournamentId)
    .eq("user_id", userId);
}

/**
 * The host chooses a judge who joined by link, by username or from their row: the link mark goes, so the start
 * gate and the seat check no longer apply. A player is refused until the host confirms (`allowPlayer`), the
 * same "Add anyway" warning a username add gives.
 */
async function clearLinkMark(
  tournamentId: string,
  userId: string,
  isPlayer: boolean,
  allowPlayer: boolean,
): Promise<"ok" | "is_player" | "failed"> {
  if (isPlayer && !allowPlayer) return "is_player";
  const { error } = await getSupabaseAdmin()
    .from("tournament_judges")
    .update({ via_link: false })
    .eq("tournament_id", tournamentId)
    .eq("user_id", userId);
  return error ? "failed" : "ok";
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
      .select("accepted_at, via_link")
      .eq("tournament_id", tournamentId)
      .eq("user_id", profile.id)
      .maybeSingle(),
    admin.from("tournament_judges").select("user_id", { count: "exact", head: true }).eq("tournament_id", tournamentId),
    admin.from("participants").select("id").eq("tournament_id", tournamentId).eq("user_id", profile.id).limit(1),
  ]);
  if (existingRes.error || countRes.error || playingRes.error) return { success: false, error: "failed" };

  const isPlayer = (playingRes.data ?? []).length > 0;
  const judge = (accepted: boolean): JudgeRow => ({
    userId: profile.id,
    username: profile.username,
    isPlayer,
    accepted,
    viaLink: false,
  });

  const existing = existingRes.data;
  if (existing) {
    // A judge who joined by the invite link: adding them by name is the host choosing them, so the link mark
    // goes. If they also play, that is the "Add anyway" warning they never got.
    if (existing.via_link === true) {
      const outcome = await clearLinkMark(tournamentId, profile.id, isPlayer, options?.allowPlayer === true);
      if (outcome === "is_player") return { success: false, error: "is_player", username: profile.username ?? name };
      if (outcome === "failed") return { success: false, error: "failed" };
    }
    await clearJudgeBlock(tournamentId, profile.id);
    return { success: true, judge: judge(existing.accepted_at != null) };
  }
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
  await clearJudgeBlock(tournamentId, profile.id);
  return { success: true, judge: judge(false) };
}

/**
 * Removes a judge and blocks the invite link for that account. The block is written first: if the delete then
 * fails, they are blocked but still a judge, and a retry finishes. The other order could leave a removed judge
 * free to rejoin by link.
 */
export async function removeJudgeAction(
  tournamentId: string,
  userId: string,
): Promise<{ success: boolean; error?: string }> {
  if (!isUuid(userId)) return { success: false, error: "not_found" };
  const access = await tournamentAccess(tournamentId);
  if (access?.role !== "host") return { success: false, error: "not_found" };

  const admin = getSupabaseAdmin();
  const { error: blockError } = await admin
    .from("tournament_judge_blocks")
    .upsert(
      { tournament_id: tournamentId, user_id: userId },
      { onConflict: "tournament_id,user_id", ignoreDuplicates: true },
    );
  if (blockError) return { success: false, error: "failed" };

  const { error } = await admin
    .from("tournament_judges")
    .delete()
    .eq("tournament_id", tournamentId)
    .eq("user_id", userId);
  return error ? { success: false, error: "failed" } : { success: true };
}

/**
 * "Let them see lists now": the host chooses a judge who joined by link, from their row, before the start or
 * while they play. Works by user id, so also for someone with no username. The same as adding them by username:
 * the link mark goes, after the player warning (`allowPlayer`), and their block is cleared. A judge the host
 * already chose is a success with nothing written. Errors: not_found, is_player, failed.
 */
export async function letJudgeInAction(
  tournamentId: string,
  userId: string,
  options?: { allowPlayer?: boolean },
): Promise<{ success: boolean; error?: string; judge?: JudgeRow }> {
  if (!isUuid(userId)) return { success: false, error: "not_found" };
  const access = await tournamentAccess(tournamentId);
  if (access?.role !== "host") return { success: false, error: "not_found" };

  const admin = getSupabaseAdmin();
  // Profiles are readable by everyone, so the caller's own client.
  const supabase = await createClient();
  const [judgeRes, seatRes, profileRes] = await Promise.all([
    admin
      .from("tournament_judges")
      .select("accepted_at, via_link")
      .eq("tournament_id", tournamentId)
      .eq("user_id", userId)
      .maybeSingle(),
    admin.from("participants").select("id").eq("tournament_id", tournamentId).eq("user_id", userId).limit(1),
    supabase.from("profiles").select("username").eq("id", userId).maybeSingle(),
  ]);
  if (judgeRes.error || seatRes.error || profileRes.error) return { success: false, error: "failed" };
  const row = judgeRes.data;
  if (!row) return { success: false, error: "not_found" };

  const isPlayer = (seatRes.data ?? []).length > 0;
  if (row.via_link === true) {
    const outcome = await clearLinkMark(tournamentId, userId, isPlayer, options?.allowPlayer === true);
    if (outcome !== "ok") return { success: false, error: outcome };
    await clearJudgeBlock(tournamentId, userId);
  }
  return {
    success: true,
    judge: {
      userId,
      username: profileRes.data?.username ?? null,
      isPlayer,
      accepted: row.accepted_at != null,
      viaLink: false,
    },
  };
}

// ─── The host's invite link ───────────────────────────────────────────

/**
 * Creates the event's invite link, or replaces it (Reset): the old token's hash then matches nothing. Refused
 * once the event has ended, since the link stops working then. Errors: not_found, ended, failed.
 */
export async function newJudgeLinkAction(
  tournamentId: string,
): Promise<{ success: boolean; error?: string; token?: string }> {
  const access = await tournamentAccess(tournamentId);
  if (access?.role !== "host") return { success: false, error: "not_found" };

  const admin = getSupabaseAdmin();
  const { data: event, error: eventError } = await admin
    .from("tournaments")
    .select("has_ended")
    .eq("id", tournamentId)
    .maybeSingle();
  if (eventError || !event) return { success: false, error: "failed" };
  if (event.has_ended === true) return { success: false, error: "ended" };

  const { token, hash } = newInviteToken();
  const { error } = await admin.from("tournament_judge_links").upsert(
    {
      tournament_id: tournamentId,
      token,
      token_hash: hash,
      created_by: access.userId,
      created_at: new Date().toISOString(),
    },
    { onConflict: "tournament_id" },
  );
  if (error) return { success: false, error: "failed" };
  return { success: true, token };
}

/** Turns the invite link off. Judges who joined keep their access. No link at all is a success. */
export async function turnOffJudgeLinkAction(tournamentId: string): Promise<{ success: boolean; error?: string }> {
  const access = await tournamentAccess(tournamentId);
  if (access?.role !== "host") return { success: false, error: "not_found" };

  const { error } = await getSupabaseAdmin()
    .from("tournament_judge_links")
    .delete()
    .eq("tournament_id", tournamentId);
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
    .select("tournament_id, via_link")
    .eq("user_id", user.id)
    .not("accepted_at", "is", null);
  if (error) return { success: false, events: [] };

  // A judge who joined by link and then took a seat in the same event has no access there (tournamentAccess),
  // so the event is left off until the host lets them in. Before the start it stays, marked: lists open then.
  const linkIds = (rows ?? []).filter((r: any) => r.via_link === true).map((r: any) => r.tournament_id as string);
  const viaLink = new Set(linkIds);
  let playing = new Set<string>();
  if (linkIds.length > 0) {
    const { data: seats, error: seatsError } = await admin
      .from("participants")
      .select("tournament_id")
      .eq("user_id", user.id)
      .in("tournament_id", linkIds);
    if (seatsError) return { success: false, events: [] };
    playing = new Set((seats ?? []).map((s: any) => s.tournament_id as string));
  }
  const ids = (rows ?? []).map((r: any) => r.tournament_id as string).filter((id) => !playing.has(id));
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
      listsAtStart: viaLink.has(t.id) && t.has_started !== true,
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
