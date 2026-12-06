// The browser auth client can read the session behind one Web Lock shared by
// every tab and window on the site, so two of them never refresh the token at
// once. This app does not: the lock it passes to the client runs the work
// straight away.
//
// Why: a host with a second tab or window open (Safari, mid-tournament) twice
// had the first one stop working until the other was closed. The first time it
// was the library's own lock, which throws after 10 s. The second time a
// version of this lock that gave up after 3 s was live, and a score still sat
// unsaved for over two minutes with nothing sent. The shared lock is the only
// thing a save waits on that another tab can hold, so it is gone.
//
// What is given up: two tabs can refresh with the same token at once. Supabase
// answers both (the server and the browser already do this to each other), and
// the library itself no longer takes this lock by default in later versions.
// Calls inside one tab are still queued by the client.
export function authLock<R>(
  _name: string,
  _acquireTimeout: number,
  fn: () => Promise<R>,
): Promise<R> {
  return fn();
}
