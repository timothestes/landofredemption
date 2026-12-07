// Tournament judges: pure helpers and the shapes the judge actions return.
// No runtime imports: the server actions use the username helpers, and the
// judge page uses the types and the summary.
// Design: docs/superpowers/specs/2026-12-05-tournament-judges-design.md

/** An event's judge cap, enforced by addJudgeAction. */
export const MAX_JUDGES = 20;

export interface JudgePlayer {
  participantId: string;
  name: string;
  dropped: boolean;
  list: { deckName: string; mainCount: number; isLegal: boolean | null } | null;
}

export interface JudgeView {
  viewer: "host" | "judge";
  event: {
    name: string;
    /** The format's label; null when the event has no format, so lists are not checked. */
    formatLabel: string | null;
    hasStarted: boolean;
    hasEnded: boolean;
    currentRound: number | null;
    nRounds: number | null;
  };
  players: JudgePlayer[];
}

/** One judge as the host's panel lists them. */
export interface JudgeRow {
  userId: string;
  username: string | null;
  /** On this event's roster under the judge's own account. Names the host typed in can't be matched. */
  isPlayer: boolean;
  /** Has opened the judge link. */
  accepted: boolean;
  /**
   * Joined through the invite link and not chosen by the host since. Such a judge sees lists only once the event
   * has started, and none while they play.
   */
  viaLink: boolean;
}

/** One event on a judge's Judging list. */
export interface JudgingEvent {
  id: string;
  name: string;
  /** The category, or the format label when there is no category. */
  typeLabel: string | null;
  hasStarted: boolean;
  hasEnded: boolean;
  currentRound: number | null;
  nRounds: number | null;
  /** A judge who joined by link and isn't let in yet: the lists open when the event starts. */
  listsAtStart: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/**
 * What the host typed, as a username to look up: trimmed, one leading "@" dropped. Null when it can't be one.
 * Usernames are set from [A-Za-z0-9_-] (setUsernameAction); a few older ones have a space or a dot. Anything
 * else is refused, so `%`, `*` and `\` never reach a LIKE pattern.
 */
export function normalizeJudgeUsername(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const name = input.trim().replace(/^@/, "");
  if (name.length === 0 || name.length > 40) return null;
  return /^[A-Za-z0-9_ .-]+$/.test(name) ? name : null;
}

/** An ILIKE pattern that matches `name` and nothing else: `_` is a wildcard unless escaped. */
export function usernameLikePattern(name: string): string {
  return name.replace(/_/g, "\\_");
}

/** The one row whose username equals `name` ignoring case; null for none or several. */
export function pickProfileByUsername<P extends { username: string | null }>(name: string, rows: P[]): P | null {
  const wanted = name.toLowerCase();
  const hits = rows.filter((r) => typeof r.username === "string" && r.username.toLowerCase() === wanted);
  return hits.length === 1 ? hits[0] : null;
}

/** By name, ignoring case; dropped players last. */
export function orderJudgePlayers(players: JudgePlayer[]): JudgePlayer[] {
  return [...players].sort(
    (a, b) =>
      Number(a.dropped) - Number(b.dropped) || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );
}

/** Counts among players who haven't dropped: everyone, those with a list, and lists the deck check failed. */
export function rosterSummary(players: JudgePlayer[]): { total: number; withList: number; flagged: number } {
  const active = players.filter((p) => !p.dropped);
  return {
    total: active.length,
    withList: active.filter((p) => p.list).length,
    flagged: active.filter((p) => p.list?.isLegal === false).length,
  };
}
