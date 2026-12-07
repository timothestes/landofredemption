// Judge invite links: pure helpers and the shapes the invite actions return.
// No runtime imports: the invite page uses them in the browser, the actions on the server.
// Design: docs/superpowers/specs/2026-12-06-judge-invites-design.md

export const JUDGE_INVITE_PATH = "/invite/judge";

/** Where the invite page keeps the token while the person signs in. */
export const INVITE_STORAGE_KEY = "lor.judgeInvite";
export const STORED_INVITE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type JudgeInviteState =
  | "ok"
  | "signed_out"
  | "dead"
  | "ended"
  | "is_host"
  | "already_judge"
  | "blocked"
  | "is_player"
  | "full";

export interface JudgeInvitePreview {
  state: JudgeInviteState;
  /** Null for dead and signed_out. */
  eventName: string | null;
  /** Set only for is_host and already_judge. */
  tournamentId: string | null;
  /** The caller's own profile has a username. False when signed out. */
  hasUsername: boolean;
  /** A judge who joins by link sees the lists only once the event has started. False for dead and signed_out. */
  eventStarted: boolean;
}

const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** 32 random bytes as base64url, and nothing else. */
export function isInviteToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN.test(value);
}

/** The link the host sends. The token rides in the fragment, which no request, log or Referer carries. */
export function judgeInviteUrl(origin: string, token: string): string {
  return `${origin}${JUDGE_INVITE_PATH}#${token}`;
}

/**
 * Which token the invite page uses, and what to leave in storage (`store`: the value to write under
 * INVITE_STORAGE_KEY, or null to remove the key).
 *
 * A fragment, when there is one, decides alone: a valid one is used and stored; an invalid one clears storage
 * and yields no token, so an older stored invite never stands in for the link just opened. With no fragment,
 * a stored token under 24 hours old is used.
 */
export function pickInviteToken(
  hash: string,
  storedRaw: string | null,
  now: number,
): { token: string | null; store: string | null } {
  if (hash.length > 0) {
    const token = hash.startsWith("#") ? hash.slice(1) : hash;
    return isInviteToken(token)
      ? { token, store: JSON.stringify({ token, savedAt: now }) }
      : { token: null, store: null };
  }
  if (storedRaw == null) return { token: null, store: null };
  let saved: unknown;
  try {
    saved = JSON.parse(storedRaw);
  } catch {
    return { token: null, store: null };
  }
  if (saved && typeof saved === "object") {
    const { token, savedAt } = saved as { token?: unknown; savedAt?: unknown };
    const age = typeof savedAt === "number" ? now - savedAt : NaN;
    if (isInviteToken(token) && age >= 0 && age <= STORED_INVITE_MAX_AGE_MS) return { token, store: storedRaw };
  }
  return { token: null, store: null };
}

/** After this answer, may the person still accept with the same token? If not, the page forgets it. */
export function inviteTokenStaysStored(state: JudgeInviteState): boolean {
  return state === "ok" || state === "signed_out" || state === "already_judge";
}
