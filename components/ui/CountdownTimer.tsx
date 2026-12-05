"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { Button } from "./button";
import { useRoundCountdown } from "./useRoundCountdown";
import { alertStartPrev, endAlertStep, pauseControlFor } from "@/lib/tournament/roundTimer";

interface CountdownTimerProps {
  startTime: string | null;
  durationMinutes: number;
  soundNotifications?: boolean;
  /** Set while the round timer is paused. */
  pausedAt: string | null | undefined;
  /** Milliseconds spent in finished pauses. */
  pausedMs: number | null | undefined;
  /** Host only: pause or resume. Without it no button is shown. */
  onTogglePause?: () => Promise<void>;
}

export default function CountdownTimer({
  startTime,
  durationMinutes,
  soundNotifications = false,
  pausedAt,
  pausedMs,
  onTogglePause,
}: CountdownTimerProps) {
  const paused = !!pausedAt;
  const { remainingSeconds, timeString, isExpired, isWarning, isUrgent } =
    useRoundCountdown(startTime, durationMinutes, { pausedAt, pausedMs });
  const [soundPlayed, setSoundPlayed] = useState(false);
  const [toggling, setToggling] = useState(false);
  const prevRemainingRef = useRef(alertStartPrev(remainingSeconds, paused));

  // Reset the once-per-round sound guard whenever a new round starts.
  useEffect(() => {
    setSoundPlayed(false);
  }, [startTime]);

  // Play the alert once, only on the live transition from >0 to 0 (not on mount
  // while already expired). A paused tick neither plays nor moves the previous
  // value on, so a resume that lands on 0 still plays — see endAlertStep.
  useEffect(() => {
    const step = endAlertStep(prevRemainingRef.current, remainingSeconds, {
      paused,
      enabled: soundNotifications && !!startTime,
      alreadyPlayed: soundPlayed,
    });
    prevRemainingRef.current = step.prevRemaining;
    if (!step.play) return;
    setSoundPlayed(true);
    try {
      const audio = new Audio("/notification-alert.mp3");
      audio.volume = 0.5;
      audio.play().catch((error) => {
        console.warn("Could not play notification sound:", error);
      });
    } catch (error) {
      console.warn("Could not play notification sound:", error);
    }
  }, [remainingSeconds, startTime, soundNotifications, soundPlayed, paused]);

  const control = onTogglePause ? pauseControlFor(pausedAt, remainingSeconds) : null;
  const toggle = async () => {
    if (!onTogglePause) return;
    setToggling(true);
    try {
      await onTogglePause();
    } finally {
      setToggling(false);
    }
  };

  // A stopped clock is quieter than a running one: muted, normal size, no pulse.
  const sizeClass =
    !paused && (isExpired || isWarning)
      ? "text-3xl sm:text-4xl font-bold"
      : "text-xl sm:text-2xl font-semibold";
  const colorClass = paused
    ? "text-muted-foreground"
    : isExpired || isWarning
      ? "text-destructive animate-pulse"
      : isUrgent
        ? "text-amber-600 dark:text-amber-400"
        : "text-foreground";

  return (
    <span className="inline-flex items-center gap-2">
      <span
        className={`font-mono tabular-nums leading-none whitespace-nowrap ${sizeClass} ${colorClass}`}
        aria-label={
          paused
            ? `Round timer paused: ${timeString} remaining`
            : isExpired
              ? "Time's up"
              : `Round timer: ${timeString} remaining`
        }
        role="status"
      >
        {timeString}
      </span>
      {paused && (
        <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
          Paused
        </span>
      )}
      {control && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={toggle}
          disabled={toggling}
          aria-label={control === "resume" ? "Resume the round timer" : "Pause the round timer"}
          className="min-h-11 sm:min-h-0 gap-1.5"
        >
          {control === "resume" ? (
            <Play className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Pause className="w-4 h-4" aria-hidden="true" />
          )}
          {control === "resume" ? "Resume" : "Pause"}
        </Button>
      )}
    </span>
  );
}
