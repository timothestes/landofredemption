import { createClient } from "@/utils/supabase/server";
import { loadEarned } from "./load";
import MyAchievements from "./MyAchievements";

export const metadata = {
  title: "Achievements",
  description: "What you have earned on Land of Redemption, and what there is still to earn.",
};

export default async function AchievementsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [earned, profile] = user
    ? await Promise.all([loadEarned(supabase, user.id), supabase.from("profiles").select("username").eq("id", user.id).maybeSingle()])
    : [[], null];

  return (
    <>
      <h1 className="font-cinzel text-3xl font-bold tracking-tight sm:text-4xl">Achievements</h1>
      {earned ? (
        <MyAchievements saved={earned} signedIn={user !== null} username={profile?.data?.username ?? null} />
      ) : (
        <p className="mt-4 text-muted-foreground">Your achievements could not be loaded. Try again in a few minutes.</p>
      )}
    </>
  );
}
