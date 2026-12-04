import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const NAME = "lock:sb-test-auth-token";

/**
 * A stand-in for the browser's navigator.locks: one exclusive lock per name,
 * shared by every "window" in the test, with `ifAvailable` and abort signals.
 */
function fakeLockManager() {
  const held = new Set<string>();
  const waiting = new Map<string, (() => void)[]>();

  const release = (name: string) => {
    held.delete(name);
    waiting.get(name)?.shift()?.();
  };

  const run = async (name: string, cb: (lock: unknown) => unknown) => {
    held.add(name);
    try {
      return await cb({ name });
    } finally {
      release(name);
    }
  };

  return {
    held,
    request(
      name: string,
      options: { ifAvailable?: boolean; signal?: AbortSignal },
      cb: (lock: unknown) => unknown,
    ) {
      if (!held.has(name)) return run(name, cb);
      if (options.ifAvailable) return Promise.resolve(cb(null));
      return new Promise((resolve, reject) => {
        const grant = () => resolve(run(name, cb));
        const queue = waiting.get(name) ?? [];
        waiting.set(name, queue);
        queue.push(grant);
        options.signal?.addEventListener("abort", () => {
          queue.splice(queue.indexOf(grant), 1);
          reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
        });
      });
    },
  };
}

/** Another window takes the lock and never lets go. */
function holdForever(locks: ReturnType<typeof fakeLockManager>) {
  void locks.request(NAME, {}, () => new Promise(() => {}));
}

describe("authLock", () => {
  let locks: ReturnType<typeof fakeLockManager>;
  let authLock: typeof import("../authLock").authLock;

  beforeEach(async () => {
    vi.useFakeTimers();
    locks = fakeLockManager();
    vi.stubGlobal("navigator", { locks });
    vi.resetModules();
    ({ authLock } = await import("../authLock"));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("holds the lock while the work runs, then lets go", async () => {
    const heldDuring = await authLock(NAME, 10000, async () => locks.held.has(NAME));
    expect(heldDuring).toBe(true);
    expect(locks.held.has(NAME)).toBe(false);
  });

  it("waits its turn when another window is only briefly busy", async () => {
    let finishOther!: () => void;
    void locks.request(NAME, {}, () => new Promise<void>((r) => (finishOther = r)));

    const fn = vi.fn(async () => "session");
    const result = authLock(NAME, 10000, fn);
    await vi.advanceTimersByTimeAsync(1000);
    expect(fn).not.toHaveBeenCalled();

    finishOther();
    await expect(result).resolves.toBe("session");
  });

  it("still reads the session when another window never lets go", async () => {
    holdForever(locks);

    const fn = vi.fn(async () => "session");
    const result = authLock(NAME, 10000, fn);
    await vi.advanceTimersByTimeAsync(3000);

    await expect(result).resolves.toBe("session");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("does not wait again for a window it has just given up on", async () => {
    holdForever(locks);
    const first = authLock(NAME, 10000, async () => 1);
    await vi.advanceTimersByTimeAsync(3000);
    await first;

    // No timers advanced: this one must not sit in the queue.
    await expect(authLock(NAME, 10000, async () => 2)).resolves.toBe(2);
  });

  it("waits again once the stuck window has had a minute", async () => {
    holdForever(locks);
    const first = authLock(NAME, 10000, async () => 1);
    await vi.advanceTimersByTimeAsync(3000);
    await first;
    await vi.advanceTimersByTimeAsync(60000);

    const fn = vi.fn(async () => 2);
    const later = authLock(NAME, 10000, fn);
    await vi.advanceTimersByTimeAsync(1000);
    expect(fn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2000);
    await expect(later).resolves.toBe(2);
  });

  it("passes on the work's own failure without running it twice", async () => {
    const fn = vi.fn(async () => {
      throw Object.assign(new Error("fetch aborted"), { name: "AbortError" });
    });
    await expect(authLock(NAME, 10000, fn)).rejects.toThrow("fetch aborted");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("a zero timeout still means only if the lock is free right now", async () => {
    holdForever(locks);
    const fn = vi.fn(async () => "refreshed");
    await expect(authLock(NAME, 0, fn)).rejects.toMatchObject({ isAcquireTimeout: true });
    expect(fn).not.toHaveBeenCalled();
  });

  it("runs the work straight away in a browser without Web Locks", async () => {
    vi.stubGlobal("navigator", {});
    await expect(authLock(NAME, 10000, async () => "session")).resolves.toBe("session");
  });
});
