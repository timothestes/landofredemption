import type { SupabaseClient } from "@supabase/supabase-js";

/** The games against the computer won in this browser, by id. */
const WON = "lor-ai-wins";
export const MANY_WINS = 5;

function wonHere(): string[] {
  try {
    const won = JSON.parse(localStorage.getItem(WON) ?? "[]");
    return Array.isArray(won) ? won.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** The games won on the player's account, on any device: none when signed out, or when they cannot be read. */
export async function winsOnAccount(supabase: SupabaseClient): Promise<string[]> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) return [];
  const { data: rows } = await supabase.from("ai_games").select("id").eq("user_id", data.session.user.id).eq("winner", "person");
  return (rows ?? []).map((row) => row.id as string);
}

/** How many games the player has won, here and on their account. A game has the same id in both places. */
export const countWins = (onAccount: string[]) => new Set([...wonHere(), ...onAccount]).size;

/** What this many wins have earned. The second one's key is from when it took ten. */
export const earnedByWins = (wins: number): string[] => (wins >= MANY_WINS ? ["ai-win", "ai-wins-10"] : wins > 0 ? ["ai-win"] : []);

/** Counts a game just won, and gives every achievement the wins so far have earned. */
export function earnedByWinning(gameId: string, onAccount: string[]): string[] {
  const here = [...new Set([...wonHere(), gameId])];
  try {
    localStorage.setItem(WON, JSON.stringify(here));
  } catch {
    // Storage is off or full: only this win and the account's count.
  }
  return earnedByWins(new Set([...here, ...onAccount]).size);
}
