export type PanelState = "not-started" | "running" | "paused" | "between-rounds";

export interface CurrentRound {
  started_at: string | null;
  is_completed: boolean;
  /** Set while the round timer is paused. Absent before migration 137. */
  paused_at?: string | null;
  /** Milliseconds the round spent in finished pauses. Absent before migration 137. */
  paused_ms?: number | null;
}

/** A round's pause, as every countdown must pass it (see migration 137). */
export interface RoundPause {
  /** When the current pause began; null or undefined while the clock runs. */
  pausedAt: string | null | undefined;
  /** Milliseconds spent in finished pauses; null or undefined reads as none. */
  pausedMs: number | null | undefined;
}

export interface Urgency {
  isExpired: boolean;
  isWarning: boolean;
  isUrgent: boolean;
}

/**
 * Seconds remaining in the round. Null startTime => full duration (round not started).
 *
 * The round ends at start + length + time spent in finished pauses. While
 * paused the clock reads as of the moment it stopped, so it holds still and
 * every screen shows the same number whatever its own clock says.
 */
export function getRemainingSeconds(
  startTime: string | null,
  durationMinutes: number,
  nowMs: number,
  pause?: RoundPause,
): number {
  if (!startTime) return durationMinutes * 60;
  const startMs = new Date(startTime).getTime();
  const endMs = startMs + durationMinutes * 60 * 1000 + (pause?.pausedMs ?? 0);
  const asOfMs = pause?.pausedAt ? new Date(pause.pausedAt).getTime() : nowMs;
  return Math.floor(Math.max(0, endMs - asOfMs) / 1000);
}

/** mm:ss, or h:mm:ss when an hour or more remains. */
export function formatRemaining(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return hours > 0
    ? `${hours}:${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`
    : `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
}

/** Escalation flags. Mirrors the existing CountdownTimer thresholds (10% / 25%). */
export function getUrgency(remainingSeconds: number, durationMinutes: number): Urgency {
  const totalSeconds = durationMinutes * 60;
  const pct = totalSeconds > 0 ? remainingSeconds / totalSeconds : 0;
  const isExpired = remainingSeconds === 0;
  const isWarning = !isExpired && pct <= 0.1;
  const isUrgent = !isExpired && !isWarning && pct <= 0.25;
  return { isExpired, isWarning, isUrgent };
}

/** Which panel state to show, derived from the current round row. Completed wins over a stale pause. */
export function derivePanelState(round: CurrentRound | null): PanelState {
  if (!round || !round.started_at) return "not-started";
  if (round.is_completed) return "between-rounds";
  if (round.paused_at) return "paused";
  return "running";
}

export type PauseControl = "pause" | "resume" | null;

/**
 * The button the host sees beside the timer. Resume whenever paused, even at
 * 00:00 (Round Length lowered during the pause), so the host is never stuck.
 * Pause only with at least a second left, the same line pause_round draws.
 */
export function pauseControlFor(
  pausedAt: string | null | undefined,
  remainingSeconds: number,
): PauseControl {
  if (pausedAt) return "resume";
  return remainingSeconds >= 1 ? "pause" : null;
}

/**
 * One tick of the end-of-round alert. It plays when a running clock steps from
 * above zero to zero. While paused nothing moves, not even the remembered
 * previous value, so a resume that lands on zero still alerts, once.
 */
export function endAlertStep(
  prevRemaining: number,
  remaining: number,
  opts: { paused: boolean; enabled: boolean; alreadyPlayed: boolean },
): { play: boolean; prevRemaining: number } {
  if (opts.paused) return { play: false, prevRemaining };
  return {
    play: opts.enabled && !opts.alreadyPlayed && prevRemaining > 0 && remaining === 0,
    prevRemaining: remaining,
  };
}

/**
 * Where the alert's remembered previous value starts when the timer mounts.
 * Running: the value on screen, so a page opened after time is up stays quiet.
 * Paused: at least 1, so a page opened on a clock frozen at 00:00 (Round
 * Length lowered during the pause) still alerts once on resume.
 */
export function alertStartPrev(remaining: number, paused: boolean): number {
  return paused ? Math.max(remaining, 1) : remaining;
}

/** A rounds row's pause, as pause_round / resume_round return it. */
export interface PauseFields {
  round_number: number;
  paused_at: string | null;
  paused_ms: number | null;
}

/**
 * The host page's round with another reading of its pause merged in. Only the
 * same round takes it, and only the pause fields change.
 */
export function mergePauseFields<T extends { round_number?: number | null }>(
  prev: T | null,
  row: PauseFields,
): T | null {
  if (!prev || prev.round_number !== row.round_number) return prev;
  return { ...prev, paused_at: row.paused_at, paused_ms: row.paused_ms };
}

/** Toast for a failed Pause or Resume. P0001 is the functions' own refusal. */
export function pauseFailureMessage(
  action: "pause" | "resume",
  errorCode: string | undefined,
): string {
  if (errorCode === "P0001") {
    return action === "pause"
      ? "The timer wasn't paused: the round is over or its time is up."
      : "The timer wasn't resumed: the round is already over.";
  }
  return action === "pause"
    ? "The timer could not be paused. Check your connection and try again."
    : "The timer could not be resumed. Check your connection and try again.";
}
