"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import UsernameModal from "@/app/decklist/my-decks/UsernameModal";
import { Button } from "@/components/ui/button";
import { earn, keptHere } from "@/lib/achievements/earn";
import type { Earned } from "@/lib/achievements/list";
import { createClient } from "@/utils/supabase/client";
import AchievementList from "./AchievementList";

/** The player's own: what is on their account, with anything earned on this device before they signed in. */
export default function MyAchievements({ saved, signedIn, username }: { saved: Earned[]; signedIn: boolean; username: string | null }) {
  const router = useRouter();
  const [here, setHere] = useState<string[]>([]);
  const [naming, setNaming] = useState(false);

  useEffect(() => {
    const kept = keptHere();
    setHere(kept);
    if (!signedIn || kept.length === 0) return;
    void earn(createClient(), []).then((result) => {
      if (result.saved) router.refresh();
    });
  }, [signedIn, router]);

  const onAccount = new Set(saved.map((e) => e.achievement));
  const earned = [...saved, ...here.filter((k) => !onAccount.has(k)).map((achievement) => ({ achievement, earnedAt: null }))];

  return (
    <>
      {!signedIn ? (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
          <p className="text-sm text-muted-foreground">
            {here.length > 0 ? "These are only kept on this device. Sign in to keep them on your profile." : "Sign in to keep what you earn on your profile."}
          </p>
          <Button asChild className="min-h-11">
            <Link href="/sign-in?redirectTo=/achievements">Sign in</Link>
          </Button>
        </div>
      ) : username ? (
        <p className="mt-2 text-sm text-muted-foreground">
          Other players can see these on{" "}
          <Link href={`/achievements/${encodeURIComponent(username)}`} className="inline-flex min-h-11 items-center text-foreground underline underline-offset-4 hover:text-primary">
            your public page
          </Link>
        </p>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
          <p className="text-sm text-muted-foreground">Choose a username to get a page you can share.</p>
          <Button variant="outline" className="min-h-11" onClick={() => setNaming(true)}>
            Choose a username
          </Button>
        </div>
      )}
      <AchievementList earned={earned} />
      {naming && (
        <UsernameModal
          description="Your username will be shown on your achievements page and your public decks."
          onClose={() => setNaming(false)}
          onSuccess={() => {
            setNaming(false);
            router.refresh();
          }}
        />
      )}
    </>
  );
}
