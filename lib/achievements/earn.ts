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

/** Puts these on the account, and gives back those it did not have yet. Null if they could not be saved. */
async function save(supabase: SupabaseClient, userId: string, keys: string[]): Promise<string[] | null> {
  const { data, error } = await supabase
    .from("player_achievements")
    .upsert(
      keys.map((achievement) => ({ user_id: userId, achievement })),
      { onConflict: "user_id,achievement", ignoreDuplicates: true },
    )
    .select("achievement");
  if (error) {
    console.error("Could not save achievements:", error.message);
    return null;
  }
  return data.map((row) => row.achievement as string);
}

/**
 * Records what a player has just earned, on their account or, signed out, on
 * this device. Gives back what is new to them, and whether it is on an account.
 */
export async function earn(supabase: SupabaseClient, keys: string[]): Promise<{ fresh: string[]; saved: boolean }> {
  const before = keptHere();
  const all = [...new Set([...before, ...keys])];
  // On the device first, so that nothing is lost if the page closes or the save fails.
  keep(all);
  const { data } = await supabase.auth.getSession();
  const fresh = data.session ? await save(supabase, data.session.user.id, all) : null;
  if (!fresh) return { fresh: keys.filter((k) => !before.includes(k)), saved: false };
  keep(keptHere().filter((k) => !all.includes(k)));
  return { fresh, saved: true };
}
