import type { CSSProperties, ReactNode } from "react";
import type { Achievement } from "@/lib/achievements/list";
import { cn } from "@/lib/utils";

interface AchievementNoticeProps {
  earned: Achievement[];
  /** Where it starts on the screen: always at the left. */
  className?: string;
  style?: CSSProperties;
  /** The colors of the game it comes up in. */
  card: string;
  /** Under the names: where to see or keep them. */
  children?: ReactNode;
}

/** Tells of achievements the moment they are earned: at the top left of the screen, in every game on the site. */
export function AchievementNotice({ earned, className, style, card, children }: AchievementNoticeProps) {
  return (
    <div role="status" className={cn("pointer-events-none flex flex-col items-start gap-2 pl-3", className)} style={style}>
      {earned.map(({ key, name, icon: Icon }, i) => (
        <div key={key} className={cn("flex items-center gap-3 rounded-md py-2 pl-3 pr-4 text-left duration-300 animate-in fade-in slide-in-from-left-4", card)}>
          <Icon aria-hidden className="h-6 w-6 shrink-0" />
          <div>
            <p className="text-sm">Achievement earned</p>
            <p className="text-base font-semibold">{name}</p>
            {i === earned.length - 1 && children}
          </div>
        </div>
      ))}
    </div>
  );
}
