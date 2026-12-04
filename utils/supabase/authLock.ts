import { NavigatorLockAcquireTimeoutError } from "@supabase/supabase-js";

// The browser auth client reads the session behind one Web Lock shared by
// every tab and window on the site, so two of them never refresh the token at
// once. Its own lock waits 10 s and then throws, so a window that held the
// lock without letting go (a request stalled in a background Safari window)
// left every other window unable to read a perfectly good session: the nav sat
// on its loading placeholders and the tracker never loaded.
//
// This one waits a short while, then does the work without the lock. The worst
// that follows is two windows refreshing with the same token, which Supabase
// allows for.
const WAIT_FOR_OTHER_WINDOW_MS = 3000;
// After giving up once, take the lock only when it is free, so a stuck window
// doesn't cost every later call another wait.
const DONT_WAIT_AGAIN_FOR_MS = 60_000;

let dontWaitUntil = 0;

export async function authLock<R>(
  name: string,
  acquireTimeout: number,
  fn: () => Promise<R>,
): Promise<R> {
  const locks = globalThis.navigator?.locks;
  if (!locks) return fn();

  // A zero timeout is the background refresh asking "only if nobody else is
  // busy": it expects this error, and skips its turn.
  if (acquireTimeout === 0) {
    return locks.request(name, { ifAvailable: true }, async (lock) => {
      if (!lock) {
        throw new NavigatorLockAcquireTimeoutError(
          `Lock "${name}" is held by another window`,
        );
      }
      return fn();
    });
  }

  if (Date.now() < dontWaitUntil) {
    return locks.request(name, { ifAvailable: true }, fn);
  }

  const giveUp = new AbortController();
  const timer = setTimeout(() => giveUp.abort(), WAIT_FOR_OTHER_WINDOW_MS);
  let granted = false;
  try {
    return await locks.request(name, { signal: giveUp.signal }, () => {
      granted = true;
      clearTimeout(timer);
      return fn();
    });
  } catch (error) {
    // Only our own give-up lands here with nothing run yet; an error from the
    // work itself is passed on.
    if (granted || (error as { name?: string })?.name !== "AbortError") {
      throw error;
    }
    dontWaitUntil = Date.now() + DONT_WAIT_AGAIN_FOR_MS;
    return fn();
  } finally {
    clearTimeout(timer);
  }
}
