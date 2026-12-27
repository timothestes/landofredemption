import type { SupabaseClient } from "@supabase/supabase-js";

/** The games against the computer won in this browser, by id. */
const WON = "lor-ai-wins";
export const MANY_WINS = 10;

function wonHere(): string[] {
  try {
    const won = JSON.parse(localStorage.getItem(WON) ?? "[]");
    return Array.isArray(won) ? won.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** Counts a game just won, and gives every achievement the wins so far have earned. */
export async function earnedByWinning(supabase: SupabaseClient, gameId: string): Promise<string[]> {
  const won = new Set([...wonHere(), gameId]);
  try {
    localStorage.setItem(WON, JSON.stringify([...won]));
  } catch {
    // Storage is off or full: only this win and the account's count.
  }
  const { data } = await supabase.auth.getSession();
  if (data.session) {
    // Wins on the player's other devices. The same game has the same id in both places.
    const { data: rows } = await supabase.from("ai_games").select("id").eq("user_id", data.session.user.id).eq("winner", "person");
    rows?.forEach((row) => won.add(row.id as string));
  }
  return won.size >= MANY_WINS ? ["ai-win", "ai-wins-10"] : ["ai-win"];
}
