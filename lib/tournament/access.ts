// Who the caller is to one tournament: its host, one of its judges, or nobody.
//
// A plain server module, deliberately not "use server": it must never be an
// endpoint of its own, and must never be re-exported from a "use server" file.
// Design: docs/superpowers/specs/2026-12-05-tournament-judges-design.md §5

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
  if (!isUuid(tournamentId)) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: hosted } = await supabase.from("tournaments").select("id").eq("id", tournamentId).maybeSingle();
  if (hosted) return { userId: user.id, role: "host", accepted: true };

  const { data: judge, error } = await getSupabaseAdmin()
    .from("tournament_judges")
    .select("user_id, accepted_at")
    .eq("tournament_id", tournamentId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error || !judge) return null;
  return { userId: user.id, role: "judge", accepted: judge.accepted_at != null };
}
