import type { SupabaseClient } from "@supabase/supabase-js";
import type { Earned } from "@/lib/achievements/list";

/** What a player has earned, or null if it could not be loaded. */
export async function loadEarned(supabase: SupabaseClient, userId: string): Promise<Earned[] | null> {
  const { data, error } = await supabase.from("player_achievements").select("achievement, earned_at").eq("user_id", userId);
  if (error) {
    console.error("Could not load achievements:", error.message);
    return null;
  }
  return data.map((row) => ({ achievement: row.achievement, earnedAt: row.earned_at }));
}
