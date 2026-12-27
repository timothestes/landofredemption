"use client";

import { useEffect, useState } from "react";
import { earnedByWinning } from "@/lib/achievements/aiWins";
import { earn, earnedBefore } from "@/lib/achievements/earn";
import { ACHIEVEMENT_GROUPS, type Achievement } from "@/lib/achievements/list";
import { createClient } from "@/utils/supabase/client";

const ALL = ACHIEVEMENT_GROUPS.flatMap((group) => group.achievements);

/** Records the achievements for beating the computer, and shows a new one above the end of the game. */
export default function WinAchievements() {
  const [news, setNews] = useState<{ earned: Achievement[]; saved: boolean } | null>(null);

  useEffect(() => {
    // The table fires this once as a game ends.
    const onOver = async (event: Event) => {
      const { id, won } = (event as CustomEvent<{ id: string; won: boolean }>).detail;
      if (!won) return;
      const supabase = createClient();
      const before = await earnedBefore(supabase);
      const fresh = (await earnedByWinning(supabase, id)).filter((key) => !before.includes(key));
      if (fresh.length === 0) return;
      const saved = await earn(supabase, fresh);
      setNews({ earned: ALL.filter((a) => fresh.includes(a.key)), saved });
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
    <div role="status" className="pointer-events-none fixed inset-x-3 top-3 z-[810] flex justify-center">
      {news && (
        <div
          className="flex items-center gap-3 rounded-md border py-2 pl-3 pr-4 text-left duration-300 animate-in fade-in slide-in-from-top-4"
          style={{ background: "var(--gf-bg)", borderColor: "var(--gf-accent)", color: "var(--gf-text-bright)" }}
        >
          {news.earned.map(({ key, name, icon: Icon }) => (
            <p key={key} className="flex items-center gap-3">
              <Icon aria-hidden className="h-7 w-7 shrink-0" style={{ color: "var(--gf-accent)" }} />
              <span>
                <span className="block text-xs">Achievement earned</span>
                <span className="block text-base font-semibold">{name}</span>
              </span>
            </p>
          ))}
          <a
            href={news.saved ? "/achievements" : "/sign-in?redirectTo=/achievements"}
            className="pointer-events-auto inline-flex min-h-11 items-center text-sm underline underline-offset-4"
          >
            {news.saved ? "See it" : "Sign in to keep it"}
          </a>
        </div>
      )}
    </div>
  );
}
