"use server";

// Opening and accepting a judge invite link. The only actions a non-host can call
// with a token; this file exports them and nothing else.
// Design: docs/superpowers/specs/2026-12-06-judge-invites-design.md §6.5
//
// The token arrives in the POST body and is never logged, echoed or put in a URL:
// lookups filter on its sha256. The only writes it can cause are to the caller's
// own tournament_judges row: the insert, or the acceptance stamp.

import { createClient } from "@/utils/supabase/server";
import { getSupabaseAdmin } from "@/lib/pricing/supabase-admin";
import { inviteTokenHash } from "@/lib/tournament/judgeInviteTokens";
import { isInviteToken, type JudgeInvitePreview, type JudgeInviteState } from "@/lib/tournament/judgeInvites";
import { MAX_JUDGES } from "@/lib/tournament/judges";

// One loose shape rather than a union: with strict off, `if (r.failed) return` doesn't narrow a union. Every field
// past `state` is set unless the state is signed_out or dead.
interface Resolution {
  failed: boolean;
  state?: JudgeInviteState;
  userId?: string;
  tournamentId?: string;
  eventName?: string;
  eventStarted?: boolean;
  createdBy?: string | null;
  hasUsername?: boolean;
  judgeAccepted?: boolean;
}

/** Every check, in the design's order. Reads only; the first check that applies decides. */
async function resolveInvite(token: unknown): Promise<Resolution> {
  if (!isInviteToken(token)) return { failed: false, state: "dead" };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { failed: false, state: "signed_out" };

  const admin = getSupabaseAdmin();
  const { data: link, error: linkError } = await admin
    .from("tournament_judge_links")
    .select("tournament_id, created_by")
    .eq("token_hash", inviteTokenHash(token))
    .maybeSingle();
  if (linkError) return { failed: true };
  if (!link) return { failed: false, state: "dead" };
  const tournamentId: string = link.tournament_id;

  const { data: event, error: eventError } = await admin
    .from("tournaments")
    .select("name, host_id, has_started, has_ended")
    .eq("id", tournamentId)
    .maybeSingle();
  if (eventError) return { failed: true };
  if (!event) return { failed: false, state: "dead" };

  const base = {
    failed: false as const,
    userId: user.id,
    tournamentId,
    eventName: event.name ?? "",
    eventStarted: event.has_started === true,
    createdBy: link.created_by ?? null,
  };
  if (event.host_id === user.id) return { ...base, state: "is_host", hasUsername: false, judgeAccepted: false };

  const [judgeRes, blockRes, seatRes, countRes, profileRes] = await Promise.all([
    admin
      .from("tournament_judges")
      .select("accepted_at")
      .eq("tournament_id", tournamentId)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin
      .from("tournament_judge_blocks")
      .select("user_id")
      .eq("tournament_id", tournamentId)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin.from("participants").select("id").eq("tournament_id", tournamentId).eq("user_id", user.id).limit(1),
    admin.from("tournament_judges").select("user_id", { count: "exact", head: true }).eq("tournament_id", tournamentId),
    // Profiles are readable by everyone, so the caller's own client.
    supabase.from("profiles").select("username").eq("id", user.id).maybeSingle(),
  ]);
  if (judgeRes.error || blockRes.error || seatRes.error || countRes.error || profileRes.error) return { failed: true };

  const username = profileRes.data?.username;
  const rest = {
    ...base,
    hasUsername: typeof username === "string" && username.trim() !== "",
    judgeAccepted: judgeRes.data?.accepted_at != null,
  };
  if (judgeRes.data) return { ...rest, state: "already_judge" };
  if (event.has_ended === true) return { ...rest, state: "ended" };
  if (blockRes.data) return { ...rest, state: "blocked" };
  if ((seatRes.data ?? []).length > 0) return { ...rest, state: "is_player" };
  // Count, then insert: people accepting at the same instant can pass 20 together. The cap is a bound, not a
  // security line.
  if ((countRes.count ?? 0) >= MAX_JUDGES) return { ...rest, state: "full" };
  return { ...rest, state: "ok" };
}

/** What the invite page shows. Writes nothing. */
export async function getJudgeInviteAction(
  token: string,
): Promise<{ success: boolean; error?: string; invite?: JudgeInvitePreview }> {
  const r = await resolveInvite(token);
  if (r.failed) return { success: false, error: "failed" };
  if (r.state === "signed_out" || r.state === "dead") {
    return {
      success: true,
      invite: { state: r.state, eventName: null, tournamentId: null, hasUsername: false, eventStarted: false },
    };
  }
  return {
    success: true,
    invite: {
      state: r.state,
      eventName: r.eventName,
      tournamentId: r.state === "is_host" || r.state === "already_judge" ? r.tournamentId : null,
      hasUsername: r.hasUsername,
      eventStarted: r.eventStarted === true,
    },
  };
}

/**
 * Makes the caller a judge of the link's event, after the same checks against fresh reads. Errors: every
 * refusing state of JudgeInvitePreview, needs_username, failed.
 */
export async function acceptJudgeInviteAction(
  token: string,
): Promise<{ success: boolean; error?: string; tournamentId?: string }> {
  const r = await resolveInvite(token);
  if (r.failed) return { success: false, error: "failed" };
  if (r.state === "signed_out" || r.state === "dead") return { success: false, error: r.state };
  const admin = getSupabaseAdmin();

  if (r.state === "already_judge") {
    // The same stamp the judge page makes, on the caller's own row only.
    if (!r.judgeAccepted) {
      const { error } = await admin
        .from("tournament_judges")
        .update({ accepted_at: new Date().toISOString() })
        .eq("tournament_id", r.tournamentId)
        .eq("user_id", r.userId)
        .is("accepted_at", null);
      if (error) return { success: false, error: "failed" };
    }
    return { success: true, tournamentId: r.tournamentId };
  }
  if (r.state !== "ok") return { success: false, error: r.state };
  if (!r.hasUsername) return { success: false, error: "needs_username" };

  // A row the host added a moment earlier wins, and keeps via_link false.
  const { error } = await admin.from("tournament_judges").upsert(
    {
      tournament_id: r.tournamentId,
      user_id: r.userId,
      added_by: r.createdBy,
      accepted_at: new Date().toISOString(),
      via_link: true,
    },
    { onConflict: "tournament_id,user_id", ignoreDuplicates: true },
  );
  if (error) return { success: false, error: "failed" };
  return { success: true, tournamentId: r.tournamentId };
}
