"use client";

import { useEffect, useState } from "react";
import { AchievementNotice } from "@/components/achievement-notice";
import { earnedByWinning, winsOnAccount } from "@/lib/achievements/aiWins";
import { earn, earnedBefore } from "@/lib/achievements/earn";
import { ACHIEVEMENT_GROUPS, type Achievement } from "@/lib/achievements/list";
import { createClient } from "@/utils/supabase/client";

const ALL = ACHIEVEMENT_GROUPS.flatMap((group) => group.achievements);

/** Records the achievements for beating the computer, and shows a new one the moment the game is won. */
export default function WinAchievements() {
  const [news, setNews] = useState<{ earned: Achievement[]; signedIn: boolean } | null>(null);

  useEffect(() => {
    const supabase = createClient();
    // Asked for as the page opens, so that a win need not wait for the network.
    const ready = Promise.all([earnedBefore(supabase), winsOnAccount(supabase), supabase.auth.getSession()]);
    const told = new Set<string>();
    // The table fires this once as a game ends.
    const onOver = async (event: Event) => {
      const { id, won } = (event as CustomEvent<{ id: string; won: boolean }>).detail;
      if (!won) return;
      const [before, onAccount, { data }] = await ready;
      const fresh = earnedByWinning(id, onAccount).filter((key) => !before.includes(key) && !told.has(key));
      if (fresh.length === 0) return;
      fresh.forEach((key) => told.add(key));
      setNews({ earned: ALL.filter((a) => fresh.includes(a.key)), signedIn: data.session !== null });
      void earn(supabase, fresh);
    };
    window.addEventListener("ai-game-over", onOver);
    return () => window.removeEventListener("ai-game-over", onOver);
  }, []);

  useEffect(() => {
    if (!news) return;
    const timer = setTimeout(() => setNews(null), 12000);
    return () => clearTimeout(timer);
  }, [news]);

  return (
    // Above the end-of-game window (800), and only its link takes a press.
    <AchievementNotice
      earned={news?.earned ?? []}
      className="pt-3"
      style={{ position: "fixed", top: "var(--board-top, 0px)", left: "var(--board-left, 0px)", zIndex: 810 }}
      card="border border-[var(--gf-accent)] bg-[var(--gf-bg)] text-[var(--gf-text-bright)] [&_svg]:text-[var(--gf-accent)]"
    >
      <a
        href={news?.signedIn ? "/achievements" : "/sign-in?redirectTo=/achievements"}
        className="pointer-events-auto inline-flex min-h-11 items-center text-sm underline underline-offset-4"
      >
        {news?.signedIn ? "All achievements" : "Sign in to keep it"}
      </a>
    </AchievementNotice>
  );
}
