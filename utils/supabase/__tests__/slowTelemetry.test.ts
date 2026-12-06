import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("slow request telemetry", () => {
  let sendBeacon: ReturnType<typeof vi.fn>;
  let timedFetch: typeof import("../slowTelemetry").timedFetch;
  let watchSlow: typeof import("../slowTelemetry").watchSlow;

  /** What each beacon carried, oldest first. */
  const reports = () =>
    Promise.all(
      sendBeacon.mock.calls.map(async ([url, blob]) => ({
        url: url as string,
        ...JSON.parse(await (blob as Blob).text()),
      })),
    );

  beforeEach(async () => {
    // A fresh copy each time: reports of one kind within a second are merged.
    vi.resetModules();
    ({ timedFetch, watchSlow } = await import("../slowTelemetry"));
    vi.useFakeTimers();
    sendBeacon = vi.fn();
    vi.stubGlobal("window", { location: { pathname: "/tracker/tournaments/abc" } });
    vi.stubGlobal("navigator", { onLine: true, sendBeacon });
    vi.stubGlobal("document", { visibilityState: "visible" });
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("says nothing about something quick", () => {
    const done = watchSlow("save.slow");
    vi.advanceTimersByTime(4999);
    done();
    vi.advanceTimersByTime(10_000);
    expect(sendBeacon).not.toHaveBeenCalled();
  });

  it("reports at five seconds, while it is still waiting", async () => {
    watchSlow("save.slow");
    vi.advanceTimersByTime(5000);

    expect(await reports()).toMatchObject([
      {
        url: "/api/telemetry/auth-anomaly",
        kind: "save.slow",
        state: "waiting",
        path: "/tracker/tournaments/abc",
        online: true,
        visibility: "visible",
      },
    ]);
  });

  it("reports again with the full time once it ends", async () => {
    const done = watchSlow("save.slow");
    vi.advanceTimersByTime(143_000);
    done();

    expect(await reports()).toMatchObject([
      { kind: "save.slow", state: "waiting", ms: 5000 },
      { kind: "save.slow", state: "done", ms: 143_000 },
    ]);
  });

  it("times a request and names the endpoint without its query", async () => {
    const response = { ok: true } as Response;
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((resolve) => setTimeout(() => resolve(response), 8000))),
    );

    const pending = timedFetch("https://x.supabase.co/rest/v1/participants?id=eq.123");
    await vi.advanceTimersByTimeAsync(8000);

    await expect(pending).resolves.toBe(response);
    expect((await reports()).at(-1)).toMatchObject({
      kind: "fetch.slow",
      state: "done",
      ms: 8000,
      target: "/rest/v1/participants",
    });
  });

  it("reports a slow request that fails, and still fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((_, reject) => setTimeout(() => reject(new TypeError("Load failed")), 60_000))),
    );

    const settled = expect(timedFetch("https://x.supabase.co/auth/v1/user")).rejects.toThrow("Load failed");
    await vi.advanceTimersByTimeAsync(60_000);
    await settled;

    expect((await reports()).at(-1)).toMatchObject({ kind: "fetch.slow", state: "done", ms: 60_000, target: "/auth/v1/user" });
  });
});
