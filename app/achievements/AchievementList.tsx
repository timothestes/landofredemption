import { withEarned, type Earned } from "@/lib/achievements/list";
import { cn } from "@/lib/utils";

// Fixed locale and zone, so that the server and the browser write the same date.
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });

/** `onlyEarned` for someone else's: what they have, without what they are missing. */
export default function AchievementList({ earned, onlyEarned = false }: { earned: Earned[]; onlyEarned?: boolean }) {
  return withEarned(earned, onlyEarned).map((group) => (
    <section key={group.name} className="mt-8">
      <div className="flex items-baseline justify-between gap-4 border-b border-border pb-2">
        <h2 className="text-lg font-semibold">{group.name}</h2>
        <p className="text-sm tabular-nums text-muted-foreground">
          {group.achievements.filter((a) => a.earned).length} of {group.total}
        </p>
      </div>
      {!onlyEarned && <p className="mt-3 text-sm text-muted-foreground">{group.open ? group.where : group.closed}</p>}
      <ul className="divide-y divide-border/60">
        {group.achievements.map(({ key, name, how, icon: Icon, earned }) => (
          <li key={key} className="flex items-center gap-4 py-3">
            <Icon aria-hidden className={cn("h-8 w-8 shrink-0", earned ? "text-primary" : "text-muted-foreground/40")} />
            <div className="min-w-0 flex-1">
              <h3 className={cn("font-medium", !earned && "text-muted-foreground")}>{name}</h3>
              <p className="text-sm text-muted-foreground">{how}</p>
            </div>
            <p className="shrink-0 text-right text-sm tabular-nums text-muted-foreground">
              {earned ? (earned.earnedAt ? day(earned.earnedAt) : "Earned") : <span className="sr-only">Not earned yet</span>}
            </p>
          </li>
        ))}
      </ul>
    </section>
  ));
}
