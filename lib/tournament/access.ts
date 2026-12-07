// Who the caller is to one tournament: its host, one of its judges, or nobody.
//
// A plain server module, deliberately not "use server": it must never be an
// endpoint of its own, and must never be re-exported from a "use server" file.
// Design: docs/superpowers/specs/2026-12-05-tournament-judges-design.md §5,
// and 2026-12-06-judge-invites-design.md §6.3 for judges who joined by link.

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

/**
 * tournamentAccess, plus why a judge row didn't count. A judge who joined by the invite link and also has a seat
 * in this event is refused (`refusedAsPlayer`) until the host adds them by username with "Add anyway": joining
 * by code never looks at judges, so this is where "open the link, then register" is stopped. A judge the host
 * added by name keeps access while playing, as before.
 */
export async function resolveTournamentAccess(
  tournamentId: unknown,
): Promise<{ access: TournamentAccess | null; refusedAsPlayer: boolean }> {
  const none = { access: null, refusedAsPlayer: false };
  if (!isUuid(tournamentId)) return none;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return none;

  const { data: hosted } = await supabase.from("tournaments").select("id").eq("id", tournamentId).maybeSingle();
  if (hosted) return { access: { userId: user.id, role: "host", accepted: true }, refusedAsPlayer: false };

  const admin = getSupabaseAdmin();
  const { data: judge, error } = await admin
    .from("tournament_judges")
    .select("user_id, accepted_at, via_link")
    .eq("tournament_id", tournamentId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error || !judge) return none;

  if (judge.via_link === true) {
    const { data: seat, error: seatError } = await admin
      .from("participants")
      .select("id")
      .eq("tournament_id", tournamentId)
      .eq("user_id", user.id)
      .limit(1);
    if (seatError) return none;
    if ((seat ?? []).length > 0) return { access: null, refusedAsPlayer: true };
  }
  return { access: { userId: user.id, role: "judge", accepted: judge.accepted_at != null }, refusedAsPlayer: false };
}
