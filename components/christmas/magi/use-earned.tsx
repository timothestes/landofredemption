import { useCallback, useEffect, useRef, useState } from "react";
import { earn, earnedBefore } from "@/lib/achievements/earn";
import { ACHIEVEMENT_GROUPS, type Achievement } from "@/lib/achievements/list";
import { cn } from "@/lib/utils";
import { createClient } from "@/utils/supabase/client";

const SHOWN_FOR = 4500;
const ALL = ACHIEVEMENT_GROUPS.flatMap((group) => group.achievements);

/** Records achievements as the game earns them, and gives what there is to show of the new ones. */
export function useEarned() {
  /** What there is nothing new to say about. */
  const told = useRef(new Set<string>());
  const [fresh, setFresh] = useState<Achievement[]>([]);
  const [showing, setShowing] = useState<Achievement[]>([]);
  const [saved, setSaved] = useState(true);

  // Asked for as the game opens, so that a notice need not wait for the network.
  useEffect(() => {
    void earnedBefore(createClient()).then((keys) => keys.forEach((k) => told.current.add(k)));
  }, []);

  /** Can be called with the same ones on every frame. */
  const tell = useCallback((keys: string[]) => {
    const untold = keys.filter((k) => !told.current.has(k));
    if (untold.length === 0) return;
    untold.forEach((k) => told.current.add(k));
    const news = ALL.filter((a) => untold.includes(a.key));
    setFresh((was) => [...was, ...news]);
    setShowing((was) => [...was, ...news]);
    void earn(createClient(), untold).then(setSaved);
  }, []);

  useEffect(() => {
    if (showing.length === 0) return;
    const timer = setTimeout(() => setShowing([]), SHOWN_FOR);
    return () => clearTimeout(timer);
  }, [showing]);

  return { tell, fresh, showing, saved };
}
type Earned = ReturnType<typeof useEarned>;

/**
 * Comes up in the corner when something is earned: under the gifts of the wise men while they walk, and clear of the
 * words at the `end`. On a phone held sideways there is no room beside a `panel`, whose EarnedLine tells of it.
 */
export function EarnedNotice({ showing, end, panel }: Pick<Earned, "showing"> & { end: boolean; panel: boolean }) {
  return (
    <div role="status" className={cn("pointer-events-none absolute left-3 flex flex-col items-start gap-2", end ? "top-3" : "top-16", panel && "[@media(max-height:500px)]:sr-only")}>
      {showing.map(({ key, name, icon: Icon }) => (
        <p key={key} className="flex items-center gap-3 rounded-md bg-[#FFF1C4] py-2 pl-3 pr-4 text-left text-[#0A1230] duration-300 animate-in fade-in slide-in-from-left-4">
          <Icon aria-hidden className="h-6 w-6 shrink-0" />
          <span>
            <span className="block text-xs">Achievement earned</span>
            <span className="block text-sm font-semibold">{name}</span>
          </span>
        </p>
      ))}
    </div>
  );
}

/** Under the buttons at the end of a walk: where to find what was earned, or how to keep it. */
export function EarnedLine({ fresh, saved }: Pick<Earned, "fresh" | "saved">) {
  if (fresh.length === 0) return null;
  const count = fresh.length === 1 ? `Achievement earned: ${fresh[0].name}` : `${fresh.length} new achievements`;
  return (
    <p className="mt-4 text-sm text-[#E8D9AE] [@media(max-height:600px)]:mt-2">
      {count}.{" "}
      {/* A plain link: a whole new page, so the game goes away even when it was opened on that very page. */}
      <a
        href={saved ? "/achievements" : "/sign-in?redirectTo=/achievements"}
        className="inline-flex min-h-11 items-center text-[#FFF1C4] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-[#E8D9AE]"
      >
        {saved ? "See your achievements" : "Sign in to keep them on your profile"}
      </a>
    </p>
  );
}
