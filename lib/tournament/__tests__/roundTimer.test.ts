import { describe, it, expect } from "vitest";
import {
  getRemainingSeconds,
  formatRemaining,
  getUrgency,
  derivePanelState,
  pauseControlFor,
  endAlertStep,
  alertStartPrev,
  mergePauseFields,
  pauseFailureMessage,
} from "../roundTimer";

const T0 = "2026-05-29T12:00:00.000Z";
const t0ms = new Date(T0).getTime();
const MIN = 60 * 1000;
const at = (ms: number) => new Date(ms).toISOString();

describe("getRemainingSeconds", () => {
  it("returns full duration when startTime is null", () => {
    expect(getRemainingSeconds(null, 45, t0ms)).toBe(45 * 60);
  });
  it("counts down from start", () => {
    expect(getRemainingSeconds(T0, 45, t0ms + 10 * 60 * 1000)).toBe(35 * 60);
  });
  it("clamps to zero at and past the end", () => {
    expect(getRemainingSeconds(T0, 45, t0ms + 45 * 60 * 1000)).toBe(0);
    expect(getRemainingSeconds(T0, 45, t0ms + 60 * 60 * 1000)).toBe(0);
  });
});

describe("getRemainingSeconds with a pause", () => {
  const pausedAt = at(t0ms + 20 * MIN);

  it("holds still while paused, as of the moment it stopped", () => {
    const pause = { pausedAt, pausedMs: 0 };
    expect(getRemainingSeconds(T0, 45, t0ms + 21 * MIN, pause)).toBe(25 * 60);
    expect(getRemainingSeconds(T0, 45, t0ms + 80 * MIN, pause)).toBe(25 * 60);
  });
  it("gives back the time spent in finished pauses", () => {
    // Paused 5 minutes earlier in the round, now 10 minutes in → 40:00 left.
    expect(getRemainingSeconds(T0, 45, t0ms + 10 * MIN, { pausedAt: null, pausedMs: 5 * MIN })).toBe(40 * 60);
  });
  it("carries on from the frozen value on resume, to the millisecond", () => {
    const pausedAtMs = t0ms + 20 * MIN + 400;
    const frozen = getRemainingSeconds(T0, 45, pausedAtMs + 7 * MIN, { pausedAt: at(pausedAtMs), pausedMs: 0 });
    const resumeMs = pausedAtMs + 7 * MIN + 123;
    const afterResume = { pausedAt: null, pausedMs: resumeMs - pausedAtMs };
    expect(getRemainingSeconds(T0, 45, resumeMs, afterResume)).toBe(frozen);
  });
  it("never reaches zero while paused, however long the pause", () => {
    const pause = { pausedAt: at(t0ms + 44 * MIN), pausedMs: 0 };
    for (const later of [1, 10, 60, 600]) {
      expect(getRemainingSeconds(T0, 45, t0ms + 44 * MIN + later * MIN, pause)).toBe(60);
    }
  });
  it("reaches zero exactly at start + length + paused time after a resume", () => {
    const pause = { pausedAt: null, pausedMs: 12 * MIN };
    expect(getRemainingSeconds(T0, 45, t0ms + 57 * MIN - 1000, pause)).toBe(1);
    expect(getRemainingSeconds(T0, 45, t0ms + 57 * MIN, pause)).toBe(0);
  });
  it("ignores a pause on a round that hasn't started", () => {
    expect(getRemainingSeconds(null, 45, t0ms, { pausedAt, pausedMs: 5 * MIN })).toBe(45 * 60);
  });
  it("reads a missing paused time as none", () => {
    expect(getRemainingSeconds(T0, 45, t0ms + 10 * MIN, { pausedAt: null, pausedMs: null })).toBe(35 * 60);
    expect(getRemainingSeconds(T0, 45, t0ms + 10 * MIN, { pausedAt: undefined, pausedMs: undefined })).toBe(35 * 60);
  });
});

describe("pauseControlFor", () => {
  const pausedAt = at(t0ms + 20 * MIN);

  it("offers Resume whenever paused, even at 00:00", () => {
    expect(pauseControlFor(pausedAt, 25 * 60)).toBe("resume");
    expect(pauseControlFor(pausedAt, 0)).toBe("resume");
  });
  it("offers Pause with at least a second left", () => {
    expect(pauseControlFor(null, 1)).toBe("pause");
    expect(pauseControlFor(undefined, 25 * 60)).toBe("pause");
  });
  it("offers nothing once time is up and the clock is running", () => {
    expect(pauseControlFor(null, 0)).toBeNull();
  });
  it("still offers Resume when a pause froze within a second of the end", () => {
    const pause = { pausedAt: at(t0ms + 45 * MIN - 500), pausedMs: 0 };
    const frozen = getRemainingSeconds(T0, 45, t0ms + 50 * MIN, pause);
    expect(frozen).toBe(0);
    expect(pauseControlFor(pause.pausedAt, frozen)).toBe("resume");
  });
});

describe("endAlertStep", () => {
  const running = { paused: false, enabled: true, alreadyPlayed: false };

  it("plays when a running clock steps from above zero to zero", () => {
    expect(endAlertStep(1, 0, running)).toEqual({ play: true, prevRemaining: 0 });
  });
  it("does not play when sound is off or it already played", () => {
    expect(endAlertStep(1, 0, { ...running, enabled: false }).play).toBe(false);
    expect(endAlertStep(1, 0, { ...running, alreadyPlayed: true }).play).toBe(false);
  });
  it("does not play on mount at zero (zero to zero)", () => {
    expect(endAlertStep(0, 0, running).play).toBe(false);
  });
  it("neither plays nor moves on while paused, even when the frozen value is zero", () => {
    expect(endAlertStep(300, 0, { ...running, paused: true })).toEqual({ play: false, prevRemaining: 300 });
  });
  it("plays once when a resume lands on zero after a paused zero", () => {
    // Round Length lowered while paused: frozen 300 → 0, then resumed.
    const whilePaused = endAlertStep(300, 0, { ...running, paused: true });
    const onResume = endAlertStep(whilePaused.prevRemaining, 0, running);
    expect(onResume.play).toBe(true);
    const nextTick = endAlertStep(onResume.prevRemaining, 0, { ...running, alreadyPlayed: true });
    expect(nextTick.play).toBe(false);
  });
});

describe("alertStartPrev", () => {
  const running = { paused: false, enabled: true, alreadyPlayed: false };

  it("starts from the value on screen while running, so mounting at zero stays quiet", () => {
    expect(alertStartPrev(0, false)).toBe(0);
    expect(alertStartPrev(300, false)).toBe(300);
  });
  it("starts from at least one while paused", () => {
    expect(alertStartPrev(0, true)).toBe(1);
    expect(alertStartPrev(300, true)).toBe(300);
  });
  it("alerts once when a page loaded paused at zero is resumed", () => {
    const start = alertStartPrev(0, true);
    const whilePaused = endAlertStep(start, 0, { ...running, paused: true });
    expect(endAlertStep(whilePaused.prevRemaining, 0, running).play).toBe(true);
  });
});

describe("mergePauseFields", () => {
  const row = { round_number: 2, paused_at: "2026-05-29T12:20:00.000Z", paused_ms: 1500 };

  it("merges the pause into the same round and keeps everything else", () => {
    const prev = { round_number: 2, started_at: T0, is_completed: false, paused_at: null, paused_ms: 0 };
    expect(mergePauseFields(prev, row)).toEqual({ ...prev, paused_at: row.paused_at, paused_ms: 1500 });
  });
  it("leaves a different round alone", () => {
    const prev = { round_number: 1, started_at: T0, paused_at: null, paused_ms: 0 };
    expect(mergePauseFields(prev, row)).toBe(prev);
  });
  it("leaves no round alone", () => {
    expect(mergePauseFields(null, row)).toBeNull();
  });
});

describe("pauseFailureMessage", () => {
  it("explains a refusal", () => {
    expect(pauseFailureMessage("pause", "P0001")).toBe(
      "The timer wasn't paused: the round is over or its time is up.",
    );
    expect(pauseFailureMessage("resume", "P0001")).toBe(
      "The timer wasn't resumed: the round is already over.",
    );
  });
  it("blames the connection for anything else", () => {
    expect(pauseFailureMessage("pause", undefined)).toBe(
      "The timer could not be paused. Check your connection and try again.",
    );
    expect(pauseFailureMessage("resume", "PGRST202")).toBe(
      "The timer could not be resumed. Check your connection and try again.",
    );
  });
});

describe("formatRemaining", () => {
  it("formats mm:ss under an hour", () => {
    expect(formatRemaining(35 * 60 + 5)).toBe("35:05");
    expect(formatRemaining(0)).toBe("00:00");
  });
  it("formats h:mm:ss at/over an hour", () => {
    expect(formatRemaining(60 * 60 + 2 * 60 + 3)).toBe("1:02:03");
  });
});

describe("getUrgency", () => {
  it("expired at zero", () => {
    expect(getUrgency(0, 45)).toEqual({ isExpired: true, isWarning: false, isUrgent: false });
  });
  it("warning within last 10%", () => {
    expect(getUrgency(200, 45)).toEqual({ isExpired: false, isWarning: true, isUrgent: false });
  });
  it("urgent within last 25% but above 10%", () => {
    expect(getUrgency(600, 45)).toEqual({ isExpired: false, isWarning: false, isUrgent: true });
  });
  it("calm above 25%", () => {
    expect(getUrgency(2000, 45)).toEqual({ isExpired: false, isWarning: false, isUrgent: false });
  });
});

describe("derivePanelState", () => {
  it("not-started when round missing", () => {
    expect(derivePanelState(null)).toBe("not-started");
  });
  it("not-started when started_at is null", () => {
    expect(derivePanelState({ started_at: null, is_completed: false })).toBe("not-started");
  });
  it("between-rounds when completed", () => {
    expect(derivePanelState({ started_at: T0, is_completed: true })).toBe("between-rounds");
  });
  it("running when started and not completed", () => {
    expect(derivePanelState({ started_at: T0, is_completed: false })).toBe("running");
  });
  it("paused when started, not completed and paused", () => {
    expect(
      derivePanelState({ started_at: T0, is_completed: false, paused_at: at(t0ms + 5 * MIN), paused_ms: 0 }),
    ).toBe("paused");
  });
  it("between-rounds when completed, even with a stale pause", () => {
    expect(
      derivePanelState({ started_at: T0, is_completed: true, paused_at: at(t0ms + 5 * MIN), paused_ms: 0 }),
    ).toBe("between-rounds");
  });
});
