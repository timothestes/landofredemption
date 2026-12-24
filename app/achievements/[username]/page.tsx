import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { withEarned } from "@/lib/achievements/list";
import { createClient } from "@/utils/supabase/server";
import AchievementList from "../AchievementList";
import { loadEarned } from "../load";

interface PageProps {
  params: Promise<{ username: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const username = decodeURIComponent((await params).username);
  return {
    title: `${username}'s Achievements`,
    // Shared by link; not something search engines should index.
    robots: { index: false, follow: false },
  };
}

export default async function PlayerAchievementsPage({ params }: PageProps) {
  const username = decodeURIComponent((await params).username);
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("id, username").eq("username", username).maybeSingle();
  if (!profile) notFound();
  const earned = await loadEarned(supabase, profile.id);

  return (
    <>
      <h1 className="break-words font-cinzel text-3xl font-bold tracking-tight sm:text-4xl">{profile.username}</h1>
      <p className="mt-1 text-muted-foreground">Achievements</p>
      {!earned ? (
        <p className="mt-6">These achievements could not be loaded. Try again in a few minutes.</p>
      ) : withEarned(earned, true).length === 0 ? (
        <p className="mt-6">None yet.</p>
      ) : (
        <AchievementList earned={earned} onlyEarned />
      )}
    </>
  );
}
