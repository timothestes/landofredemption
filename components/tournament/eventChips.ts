import type { HostedStatus } from "@/utils/tournament/hostedEvents";

/** The category/format chip on an event row. */
export const FORMAT_CHIP =
  "inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs font-semibold tracking-wide text-muted-foreground";

// The host page's status pill colours: amber before the start, foreground
// while running, muted once ended. Green marks the one finished state.
export const STATUS_TONE: Record<HostedStatus["kind"], string> = {
  not_started: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  in_progress: "bg-foreground/10 text-foreground",
  ended: "bg-muted text-muted-foreground",
  published: "bg-primary/10 text-primary",
};
