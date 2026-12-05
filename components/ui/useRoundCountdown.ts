"use client";

import { useEffect, useState } from "react";
import {
  getRemainingSeconds,
  formatRemaining,
  getUrgency,
  type RoundPause,
  type Urgency,
} from "@/lib/tournament/roundTimer";

export interface RoundCountdown extends Urgency {
  remainingSeconds: number;
  timeString: string;
}

/** Ticks every second off `startTime` + `durationMinutes`. Pure of audio/theme.
 *
 * `pause` is required so no clock can forget it: while `pausedAt` is set the
 * value holds still, and time spent in finished pauses is given back.
 *
 * `clockOffsetMs` is added to the local clock before comparing — the public
 * live page passes (server now − phone now) so a phone with a wrong clock
 * still shows the host's countdown. Defaults to 0 (trust the local clock). */
export function useRoundCountdown(
  startTime: string | null,
  durationMinutes: number,
  pause: RoundPause,
  clockOffsetMs: number = 0,
): RoundCountdown {
  const { pausedAt, pausedMs } = pause;
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    getRemainingSeconds(startTime, durationMinutes, new Date().getTime() + clockOffsetMs, {
      pausedAt,
      pausedMs,
    }),
  );

  useEffect(() => {
    const read = () =>
      getRemainingSeconds(startTime, durationMinutes, new Date().getTime() + clockOffsetMs, {
        pausedAt,
        pausedMs,
      });
    setRemainingSeconds(read());
    // A paused clock holds still; nothing to tick.
    if (!startTime || pausedAt) return;
    const id = setInterval(() => setRemainingSeconds(read()), 1000);
    return () => clearInterval(id);
  }, [startTime, durationMinutes, clockOffsetMs, pausedAt, pausedMs]);

  return {
    remainingSeconds,
    timeString: formatRemaining(remainingSeconds),
    ...getUrgency(remainingSeconds, durationMinutes),
  };
}
