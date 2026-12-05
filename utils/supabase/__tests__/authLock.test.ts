import { afterEach, describe, expect, it, vi } from "vitest";
import { authLock } from "../authLock";

const NAME = "lock:sb-test-auth-token";

describe("authLock", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("runs the work and hands back its result", async () => {
    await expect(authLock(NAME, 10000, async () => "session")).resolves.toBe("session");
  });

  it("never waits on another tab: the browser's lock is not asked for", async () => {
    // A lock another tab holds and never releases, in a browser that also
    // ignores every way of giving up on it.
    const request = vi.fn(() => new Promise(() => {}));
    vi.stubGlobal("navigator", { locks: { request } });

    await expect(authLock(NAME, 10000, async () => "session")).resolves.toBe("session");
    await expect(authLock(NAME, 0, async () => "refreshed")).resolves.toBe("refreshed");
    expect(request).not.toHaveBeenCalled();
  });

  it("passes on the work's own failure", async () => {
    const fn = vi.fn(async () => {
      throw new Error("fetch failed");
    });
    await expect(authLock(NAME, 10000, fn)).rejects.toThrow("fetch failed");
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
