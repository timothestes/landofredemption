import type { SupabaseClient } from "@supabase/supabase-js";

/** Earned on this device and not yet on an account. */
const KEPT = "lor-achievements";

export function keptHere(): string[] {
  try {
    const kept = JSON.parse(localStorage.getItem(KEPT) ?? "[]");
    return Array.isArray(kept) ? kept.filter((k) => typeof k === "string") : [];
  } catch {
    return [];
  }
}
function keep(keys: string[]) {
  try {
    if (keys.length > 0) localStorage.setItem(KEPT, JSON.stringify(keys));
    else localStorage.removeItem(KEPT);
  } catch {
    // Storage is off or full: it is only not kept.
  }
}

/** What the player already has, on this device and on their account. */
export async function earnedBefore(supabase: SupabaseClient): Promise<string[]> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) return keptHere();
  const { data: rows } = await supabase.from("player_achievements").select("achievement").eq("user_id", data.session.user.id);
  return [...keptHere(), ...(rows ?? []).map((row) => row.achievement as string)];
}

/**
 * Records what a player has just earned, on their account or, signed out, on
 * this device. Gives back whether it is on an account.
 */
export async function earn(supabase: SupabaseClient, keys: string[]): Promise<boolean> {
  const all = [...new Set([...keptHere(), ...keys])];
  // On the device first, so that nothing is lost if the page closes or the save fails.
  keep(all);
  const { data } = await supabase.auth.getSession();
  if (!data.session) return false;
  const user_id = data.session.user.id;
  const { error } = await supabase.from("player_achievements").upsert(
    all.map((achievement) => ({ user_id, achievement })),
    { onConflict: "user_id,achievement", ignoreDuplicates: true },
  );
  if (error) {
    console.error("Could not save achievements:", error.message);
    return false;
  }
  keep(keptHere().filter((k) => !all.includes(k)));
  return true;
}
