"use client";

import { useRoundCountdown } from "./useRoundCountdown";

interface RoundProgressBarProps {
  startTime: string | null;
  durationMinutes: number;
  /** Set while the round timer is paused. */
  pausedAt: string | null | undefined;
  /** Milliseconds spent in finished pauses. */
  pausedMs: number | null | undefined;
}

// Thin ambient indicator pinned to the top edge of the round-active sticky
// header. Gives at-a-glance "how much time is left" without forcing the player
// to read the digits — they fill in the precision.
export default function RoundProgressBar({
  startTime,
  durationMinutes,
  pausedAt,
  pausedMs,
}: RoundProgressBarProps) {
  const { remainingSeconds, isExpired, isWarning, isUrgent } = useRoundCountdown(
    startTime,
    durationMinutes,
    { pausedAt, pausedMs },
  );

  const total = durationMinutes * 60;
  const percent = total > 0 ? Math.max(0, Math.min(1, remainingSeconds / total)) : 0;

  // Paused: the bar stops where it is, in the neutral fill.
  const fillClass = pausedAt
    ? "bg-foreground/40"
    : isExpired || isWarning
      ? "bg-destructive"
      : isUrgent
        ? "bg-amber-500"
        : "bg-foreground/40";

  return (
    <div
      className="absolute top-0 left-0 right-0 h-1 bg-muted/40 overflow-hidden"
      aria-hidden="true"
    >
      <div
        className={`h-full transition-[width] duration-1000 ease-linear ${fillClass}`}
        style={{ width: `${percent * 100}%` }}
      />
    </div>
  );
}
