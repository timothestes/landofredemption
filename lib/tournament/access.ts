// Who the caller is to one tournament: its host, one of its judges, or nobody.
//
// A plain server module, deliberately not "use server": it must never be an
// endpoint of its own, and must never be re-exported from a "use server" file.
// Design: docs/superpowers/specs/2026-12-05-tournament-judges-design.md §5,
// and 2026-12-06-judge-invites-design.md §6.3 for judges who joined by link.
//
// Registration closes at the start: submitToTournament and tournament_qr_join
// (084) both refuse once has_started, and only Start writes has_started (true).
// The link-judge start gate below depends on that.

import { createClient } from "@/utils/supabase/server";
import { getSupabaseAdmin } from "@/lib/pricing/supabase-admin";
import { isUuid } from "./judges";

export type TournamentRole = "host" | "judge";

export interface TournamentAccess {
  userId: string;
  role: TournamentRole;
  /** A judge who has opened the judge link. Always true for the host. */
  accepted: boolean;
}

/**
 * Null for a malformed id, a signed-out caller, and everyone who is neither host nor judge.
 *
 * Host: the user-scoped read of the tournament row succeeds (host_can_access_tournaments), the same proof as
 * requireHost. It returns before tournament_judges is read, so hosts keep working if that table is missing.
 * Judge: a tournament_judges row for THIS tournament and THIS user, read with the admin client because the
 * table is default-deny. A read error counts as no access. Never cached: a removed judge is refused on their
 * next request.
 */
export async function tournamentAccess(tournamentId: unknown): Promise<TournamentAccess | null> {
  return (await resolveTournamentAccess(tournamentId)).access;
}

/** Why a link judge's row doesn't count yet: they hold a seat in the event, or it hasn't started. */
export type JudgeRefusal = "playing" | "not_started";

/**
 * tournamentAccess, plus why a judge row didn't count. A judge who joined by the invite link, and whom the host
 * hasn't chosen since (by username, or "Let them see lists now"), sees lists only once the event has started and
 * only while they hold no seat in it. Lists are handed in as players join, before the start, and registration
 * closes at the start; so a link judge can never read the lists and then register. A judge the host chose keeps
 * access before the start and while playing, as before.
 */
export async function resolveTournamentAccess(
  tournamentId: unknown,
): Promise<{ access: TournamentAccess | null; refused: JudgeRefusal | null }> {
  const none = { access: null, refused: null };
  if (!isUuid(tournamentId)) return none;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return none;

  const { data: hosted } = await supabase.from("tournaments").select("id").eq("id", tournamentId).maybeSingle();
  if (hosted) return { access: { userId: user.id, role: "host", accepted: true }, refused: null };

  const admin = getSupabaseAdmin();
  const { data: judge, error } = await admin
    .from("tournament_judges")
    .select("user_id, accepted_at, via_link")
    .eq("tournament_id", tournamentId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error || !judge) return none;

  if (judge.via_link === true) {
    const [seatRes, eventRes] = await Promise.all([
      admin.from("participants").select("id").eq("tournament_id", tournamentId).eq("user_id", user.id).limit(1),
      admin.from("tournaments").select("has_started").eq("id", tournamentId).maybeSingle(),
    ]);
    if (seatRes.error || eventRes.error || !eventRes.data) return none;
    // A seat first: it refuses for good, where the start only makes them wait.
    if ((seatRes.data ?? []).length > 0) return { access: null, refused: "playing" };
    if (eventRes.data.has_started !== true) return { access: null, refused: "not_started" };
  }
  return { access: { userId: user.id, role: "judge", accepted: judge.accepted_at != null }, refused: null };
}
