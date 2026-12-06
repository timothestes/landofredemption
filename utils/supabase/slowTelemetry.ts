import { reportAuthAnomaly } from "./getUserSafe";

// A host's score once sat unsaved for over two minutes with nothing reaching
// the server, and nothing recorded why. These report anything that slow to the
// same sink as the auth anomalies ("[auth-anomaly]" in the function logs), so
// the next one says which part waited: a "fetch.slow" names a request that hung
// on the network; a "save.slow" with no slow request beside it means the wait
// was before anything was sent.
const SLOW_MS = 5000;

/**
 * Start timing something. Reports once when it has been going for five
 * seconds ("waiting", in case the page is closed before it ends) and again
 * with the full time when the returned function is called ("done").
 */
export function watchSlow(
  kind: string,
  detail: Record<string, unknown> = {},
): () => void {
  const startedAt = Date.now();
  const timer = setTimeout(
    () => reportAuthAnomaly({ kind, state: "waiting", ms: SLOW_MS, ...detail }),
    SLOW_MS,
  );
  return () => {
    clearTimeout(timer);
    const ms = Date.now() - startedAt;
    if (ms >= SLOW_MS) reportAuthAnomaly({ kind, state: "done", ms, ...detail });
  };
}

/** `fetch` for the browser Supabase client: the same call, timed. */
export const timedFetch: typeof fetch = async (input, init) => {
  const url =
    typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const done = watchSlow("fetch.slow", { target: new URL(url).pathname });
  try {
    return await fetch(input, init);
  } finally {
    done();
  }
};
