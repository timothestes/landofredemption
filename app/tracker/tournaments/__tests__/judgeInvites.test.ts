import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { FakeDb } from "./_fakeSupabase";

// Judge invite links (design 2026-12-06, Part A). Seeded in-memory tables with every filter applied, as in
// judgeActions.test.ts. Nothing here touches the network or a database.

let userClient: any = null;
let adminClient: any = null;
vi.mock("@/utils/supabase/server", () => ({ createClient: vi.fn(async () => userClient) }));
vi.mock("@/lib/pricing/supabase-admin", () => ({ getSupabaseAdmin: vi.fn(() => adminClient) }));

// actions.ts imports these; they reach the card catalog or are not under test.
vi.mock("@/utils/tournament/stateAdapter", () => ({ buildStateFromSupabase: vi.fn(async () => null) }));
vi.mock("@/lib/tournament/standings", () => ({ computeFinalStandings: () => [] }));
vi.mock("@/lib/tournament/deckSubmission", () => ({
  buildDeckSubmission: vi.fn(),
  cleanSnapshotCards: vi.fn(),
  checkSnapshotCards: vi.fn(),
}));
vi.mock("@/utils/deckcheck", () => ({ checkDeck: vi.fn() }));
vi.mock("@/lib/tournament/joinCodes", () => ({ generateJoinCode: vi.fn() }));

import {
  addJudgeAction,
  getJudgeViewAction,
  leaveJudgingAction,
  letJudgeInAction,
  listJudgesAction,
  listJudgingAction,
  newJudgeLinkAction,
  removeJudgeAction,
  turnOffJudgeLinkAction,
} from "../judge-actions";
import { getSubmissionAction } from "../actions";
import { acceptJudgeInviteAction, getJudgeInviteAction } from "@/app/invite/judge/actions";
import { inviteTokenHash } from "@/lib/tournament/judgeInviteTokens";

const T = "11111111-1111-4111-8111-111111111111";
const T2 = "22222222-2222-4222-8222-222222222222";
const HOST = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_HOST = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const JUDGE = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const JUDGE_T2 = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const PLAYER = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const JOINER = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const NONAME = "12121212-1212-4121-8121-121212121212";
const OTHER_JUDGE = "34343434-3434-4343-8343-343434343434";
const STRANGER = "99999999-9999-4999-8999-999999999999";
const P1 = "a1111111-1111-4111-8111-111111111111";
const P_JOINER_T2 = "b1111111-1111-4111-8111-111111111111";

const TOKEN_T = "TtTtTtTtTtTtTtTtTtTtT-_tTtTtTtTtTtTtTtTtTtT"; // 43 base64url characters
const TOKEN_T2 = "UuUuUuUuUuUuUuUuUuUuU-_uUuUuUuUuUuUuUuUuUuU";
const UNKNOWN = "ZzZzZzZzZzZzZzZzZzZzZ-_zZzZzZzZzZzZzZzZzZzZ";

const snapshot = (deckName: string, main: number) => ({
  deckName,
  deckFormat: "Limited",
  cards: [{ name: "Main Card", set: "Pi", imgFile: "m.jpg", quantity: main, zone: "main" }],
});

function seed() {
  return new FakeDb({
    tournaments: [
      {
        id: T, host_id: HOST, name: "Dec 6, 2026 Regional Type 1 Tournament", category: "Type 1",
        deck_format: "Limited", has_started: false, has_ended: false, current_round: null, n_rounds: null,
        created_at: "2026-12-06T09:00:00Z",
      },
      {
        id: T2, host_id: OTHER_HOST, name: "Nov 1, 2026 Type 2 Tournament", category: "Type 2",
        deck_format: "T2", has_started: false, has_ended: false, current_round: null, n_rounds: null,
        created_at: "2026-11-01T09:00:00Z",
      },
    ],
    tournament_judge_links: [
      { tournament_id: T, token: TOKEN_T, token_hash: inviteTokenHash(TOKEN_T), created_by: HOST, created_at: "2026-12-06T08:00:00Z" },
      { tournament_id: T2, token: TOKEN_T2, token_hash: inviteTokenHash(TOKEN_T2), created_by: OTHER_HOST, created_at: "2026-11-01T08:00:00Z" },
    ],
    tournament_judges: [
      { tournament_id: T, user_id: JUDGE, added_by: HOST, created_at: "2026-12-06T07:00:00Z", accepted_at: null, via_link: false },
      { tournament_id: T2, user_id: JUDGE_T2, added_by: OTHER_HOST, created_at: "2026-11-01T07:00:00Z", accepted_at: "2026-11-01T07:30:00Z", via_link: false },
    ],
    tournament_judge_blocks: [],
    participants: [
      { id: P1, tournament_id: T, name: "Bob Brown", user_id: PLAYER, dropped_out: false },
      // JOINER plays in T2 only: never a player of T.
      { id: P_JOINER_T2, tournament_id: T2, name: "Joiner", user_id: JOINER, dropped_out: false },
    ],
    tournament_deck_submissions: [
      {
        id: "s1", tournament_id: T, participant_id: P1, deck_id: null, submitted_by: PLAYER, source: "player",
        deck_snapshot: snapshot("Babylon Reborn", 56), is_legal: true, deckcheck_issues: null,
        submitted_at: "2026-12-06T08:00:00Z",
      },
    ],
    profiles: [
      { id: HOST, username: "hosty" },
      { id: JUDGE, username: "judgy" },
      { id: JUDGE_T2, username: "elsewhere" },
      { id: PLAYER, username: "bobby" },
      { id: JOINER, username: "joiner" },
      { id: NONAME, username: null },
      { id: OTHER_JUDGE, username: "other" },
      { id: STRANGER, username: "stranger" },
    ],
  });
}

let db: FakeDb;
function as(userId: string | null) {
  userClient = db.user(userId);
  adminClient = db.admin();
}
const judgeRow = (tournamentId: string, userId: string) =>
  db.rows("tournament_judges").find((j) => j.tournament_id === tournamentId && j.user_id === userId);
const linkFor = (tournamentId: string) => db.rows("tournament_judge_links").filter((l) => l.tournament_id === tournamentId);
const openState = async (token: unknown) => (await getJudgeInviteAction(token as any)).invite?.state;

// Fails the file if any action logs a token.
const consoleSpies: ReturnType<typeof vi.spyOn>[] = [];
beforeEach(() => {
  vi.clearAllMocks();
  db = seed();
  consoleSpies.length = 0;
  for (const method of ["log", "warn", "error", "info", "debug"] as const) {
    consoleSpies.push(vi.spyOn(console, method).mockImplementation(() => {}));
  }
});
afterEach(() => {
  const tokens = [TOKEN_T, TOKEN_T2, UNKNOWN, ...db.rows("tournament_judge_links").map((l) => l.token)];
  for (const spy of consoleSpies) {
    const text = JSON.stringify(spy.mock.calls);
    for (const token of tokens) expect(text).not.toContain(token);
    spy.mockRestore();
  }
});

// ─── The host's link actions ──────────────────────────────────────────

describe("host link actions", () => {
  it.each([
    ["signed out", null],
    ["a stranger", STRANGER],
    ["a judge of this event", JUDGE],
    ["another event's host", OTHER_HOST],
  ])("%s: not_found, nothing written, no token returned", async (_label, caller) => {
    as(caller);
    const results = [await newJudgeLinkAction(T), await turnOffJudgeLinkAction(T), await listJudgesAction(T)];
    for (const r of results) {
      expect(r.success).toBe(false);
      expect(r.error).toBe("not_found");
      expect(JSON.stringify(r)).not.toContain(TOKEN_T);
    }
    expect((results[2] as any).linkToken).toBeNull();
    expect(db.writes).toEqual([]);
    expect(linkFor(T)).toHaveLength(1);
  });

  it("malformed ids: refused without throwing", async () => {
    as(HOST);
    for (const bad of [undefined, null, 42, {}, "t1", `${T}x`]) {
      expect((await newJudgeLinkAction(bad as any)).success).toBe(false);
      expect((await turnOffJudgeLinkAction(bad as any)).success).toBe(false);
    }
    expect(db.writes).toEqual([]);
  });

  it("the host creates a link: the stored hash is the sha256 of the returned token", async () => {
    db.tables.tournament_judge_links = db.rows("tournament_judge_links").filter((l) => l.tournament_id !== T);
    as(HOST);
    const r = await newJudgeLinkAction(T);
    expect(r.success).toBe(true);
    expect(r.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const [row] = linkFor(T);
    expect(row).toMatchObject({ tournament_id: T, token: r.token, token_hash: inviteTokenHash(r.token!), created_by: HOST });
  });

  it("reset: still one row for the event, and the old token is dead", async () => {
    as(HOST);
    const r = await newJudgeLinkAction(T);
    expect(r.success).toBe(true);
    expect(r.token).not.toBe(TOKEN_T);
    expect(linkFor(T)).toHaveLength(1);
    as(JOINER);
    expect(await openState(TOKEN_T)).toBe("dead");
    expect(await openState(r.token)).toBe("ok");
  });

  it("turn off: deletes this event's link only", async () => {
    as(HOST);
    expect(await turnOffJudgeLinkAction(T)).toEqual({ success: true });
    expect(linkFor(T)).toEqual([]);
    expect(linkFor(T2)).toHaveLength(1);
    as(JOINER);
    expect(await openState(TOKEN_T)).toBe("dead");
    // Turning off a link that isn't there is still a success.
    as(HOST);
    expect(await turnOffJudgeLinkAction(T)).toEqual({ success: true });
  });

  it("an ended event: newJudgeLinkAction refuses with ended and writes nothing", async () => {
    db.rows("tournaments")[0].has_ended = true;
    as(HOST);
    expect(await newJudgeLinkAction(T)).toEqual({ success: false, error: "ended" });
    expect(db.writes).toEqual([]);
  });

  it("listJudgesAction returns the link, the start and the end state even with no judges", async () => {
    db.tables.tournament_judges = db.rows("tournament_judges").filter((j) => j.tournament_id !== T);
    as(HOST);
    expect(await listJudgesAction(T)).toEqual({
      success: true, judges: [], linkToken: TOKEN_T, eventStarted: false, eventEnded: false,
    });
    db.rows("tournaments")[0].has_started = true;
    db.rows("tournaments")[0].has_ended = true;
    expect(await listJudgesAction(T)).toEqual({
      success: true, judges: [], linkToken: TOKEN_T, eventStarted: true, eventEnded: true,
    });
  });

  it("listJudgesAction: no link is a null token; a failed link read is a failure", async () => {
    db.tables.tournament_judge_links = [];
    as(HOST);
    expect((await listJudgesAction(T)).linkToken).toBeNull();
    db.failing.set("tournament_judge_links", { message: "boom" });
    expect((await listJudgesAction(T)).success).toBe(false);
  });
});

// ─── Refusals: the same answer from opening and from accepting ────────

describe("refusals, from both getJudgeInviteAction and acceptJudgeInviteAction, with no write", () => {
  async function expectRefused(caller: string | null, token: unknown, state: string) {
    as(caller);
    const open = await getJudgeInviteAction(token as any);
    expect(open.success).toBe(true);
    expect(open.invite!.state).toBe(state);
    const accept = await acceptJudgeInviteAction(token as any);
    expect(accept).toEqual({ success: false, error: state });
    expect(db.writes).toEqual([]);
  }

  it("not a token: dead, nothing read", async () => {
    for (const bad of [undefined, null, 42, {}, "abc", `${TOKEN_T}x`, `/invite/judge/${TOKEN_T}`]) {
      await expectRefused(JOINER, bad, "dead");
    }
    expect(db.reads).toEqual([]);
  });

  it("signed out: signed_out, nothing read", async () => {
    await expectRefused(null, TOKEN_T, "signed_out");
    expect(db.reads).toEqual([]);
    as(null);
    expect((await getJudgeInviteAction(TOKEN_T)).invite).toEqual({
      state: "signed_out", eventName: null, tournamentId: null, hasUsername: false, eventStarted: false,
    });
  });

  it("an unknown token: dead, and no event named", async () => {
    await expectRefused(JOINER, UNKNOWN, "dead");
    as(JOINER);
    expect((await getJudgeInviteAction(UNKNOWN)).invite).toEqual({
      state: "dead", eventName: null, tournamentId: null, hasUsername: false, eventStarted: false,
    });
  });

  it("an ended event: ended", async () => {
    db.rows("tournaments")[0].has_ended = true;
    await expectRefused(JOINER, TOKEN_T, "ended");
  });

  it("the host: is_host, with the event id", async () => {
    await expectRefused(HOST, TOKEN_T, "is_host");
    as(HOST);
    expect((await getJudgeInviteAction(TOKEN_T)).invite!.tournamentId).toBe(T);
  });

  it("a blocked account: blocked", async () => {
    db.rows("tournament_judge_blocks").push({ tournament_id: T, user_id: JOINER });
    await expectRefused(JOINER, TOKEN_T, "blocked");
  });

  it("a block in another event doesn't count", async () => {
    db.rows("tournament_judge_blocks").push({ tournament_id: T2, user_id: JOINER });
    as(JOINER);
    expect(await openState(TOKEN_T)).toBe("ok");
  });

  it("a player in this event: is_player", async () => {
    await expectRefused(PLAYER, TOKEN_T, "is_player");
  });

  it("20 judges: full; 19 judges: ok", async () => {
    // T has JUDGE; 18 more makes 19.
    for (let i = 0; i < 18; i++) {
      db.rows("tournament_judges").push({ tournament_id: T, user_id: `filler-${i}`, accepted_at: null, via_link: false });
    }
    as(JOINER);
    expect(await openState(TOKEN_T)).toBe("ok");
    db.rows("tournament_judges").push({ tournament_id: T, user_id: "filler-19", accepted_at: null, via_link: false });
    await expectRefused(JOINER, TOKEN_T, "full");
  });

  it("another event's full roster doesn't count", async () => {
    for (let i = 0; i < 20; i++) {
      db.rows("tournament_judges").push({ tournament_id: T2, user_id: `filler-${i}`, accepted_at: null, via_link: false });
    }
    as(JOINER);
    expect(await openState(TOKEN_T)).toBe("ok");
  });

  it("opened while open, then the host ends the event: accept returns ended and writes nothing", async () => {
    as(JOINER);
    expect(await openState(TOKEN_T)).toBe("ok");
    db.rows("tournaments")[0].has_ended = true;
    expect(await acceptJudgeInviteAction(TOKEN_T)).toEqual({ success: false, error: "ended" });
    expect(db.writes).toEqual([]);
  });

  it("a read error: failed, nothing written", async () => {
    db.failing.set("tournament_judge_links", { message: "boom" });
    as(JOINER);
    expect(await getJudgeInviteAction(TOKEN_T)).toEqual({ success: false, error: "failed" });
    expect(await acceptJudgeInviteAction(TOKEN_T)).toEqual({ success: false, error: "failed" });
    expect(db.writes).toEqual([]);
  });
});

// ─── Accepting ────────────────────────────────────────────────────────

describe("accepting the link", () => {
  it("open: ok with the event name, no event id, whether they have a username, and whether it has started", async () => {
    as(JOINER);
    expect(await getJudgeInviteAction(TOKEN_T)).toEqual({
      success: true,
      invite: {
        state: "ok", eventName: "Dec 6, 2026 Regional Type 1 Tournament", tournamentId: null, hasUsername: true,
        eventStarted: false,
      },
    });
    db.rows("tournaments")[0].has_started = true;
    expect((await getJudgeInviteAction(TOKEN_T)).invite!.eventStarted).toBe(true);
    expect(db.writes).toEqual([]);
  });

  it("accept inserts exactly one row: this event, the caller, accepted, via the link", async () => {
    as(JOINER);
    expect(await acceptJudgeInviteAction(TOKEN_T)).toEqual({ success: true, tournamentId: T });
    expect(db.changes()).toEqual([{ client: "admin", table: "tournament_judges", op: "upsert", affected: 1 }]);
    expect(judgeRow(T, JOINER)).toMatchObject({ added_by: HOST, via_link: true, accepted_at: expect.any(String) });
    // Their seat in T2 is untouched, and they became a judge of T only.
    expect(judgeRow(T2, JOINER)).toBeUndefined();
  });

  it("a judge of another event who uses this link becomes a judge of this event only", async () => {
    as(JUDGE_T2);
    expect(await acceptJudgeInviteAction(TOKEN_T)).toEqual({ success: true, tournamentId: T });
    expect(judgeRow(T, JUDGE_T2)).toMatchObject({ via_link: true });
    expect(judgeRow(T2, JUDGE_T2)).toMatchObject({ via_link: false, accepted_at: "2026-11-01T07:30:00Z" });
  });

  it("no username: open says so, accept refuses with needs_username until one is set", async () => {
    as(NONAME);
    expect((await getJudgeInviteAction(TOKEN_T)).invite).toMatchObject({ state: "ok", hasUsername: false });
    expect(await acceptJudgeInviteAction(TOKEN_T)).toEqual({ success: false, error: "needs_username" });
    expect(db.writes).toEqual([]);
    db.rows("profiles").find((p) => p.id === NONAME)!.username = "newname";
    expect(await acceptJudgeInviteAction(TOKEN_T)).toEqual({ success: true, tournamentId: T });
  });

  it("an empty username counts as none", async () => {
    db.rows("profiles").find((p) => p.id === NONAME)!.username = "";
    as(NONAME);
    expect(await acceptJudgeInviteAction(TOKEN_T)).toEqual({ success: false, error: "needs_username" });
  });

  it("already a judge: open names the event id; accept stamps only the caller's row in this event", async () => {
    // Rows each filter must keep out: another unaccepted judge of T (the user filter), and the caller's own
    // unaccepted row in T2 (the tournament filter).
    db.rows("tournament_judges").push(
      { tournament_id: T, user_id: OTHER_JUDGE, accepted_at: null, via_link: false },
      { tournament_id: T2, user_id: JUDGE, accepted_at: null, via_link: false },
    );
    as(JUDGE);
    expect((await getJudgeInviteAction(TOKEN_T)).invite).toMatchObject({ state: "already_judge", tournamentId: T });
    expect(await acceptJudgeInviteAction(TOKEN_T)).toEqual({ success: true, tournamentId: T });
    expect(judgeRow(T, JUDGE)!.accepted_at).toEqual(expect.any(String));
    expect(judgeRow(T, JUDGE)!.via_link).toBe(false);
    expect(judgeRow(T, OTHER_JUDGE)!.accepted_at).toBeNull();
    expect(judgeRow(T2, JUDGE)!.accepted_at).toBeNull();
    expect(db.changes()).toEqual([{ client: "admin", table: "tournament_judges", op: "update", affected: 1 }]);

    // A second accept writes nothing.
    const before = db.changes().length;
    expect(await acceptJudgeInviteAction(TOKEN_T)).toEqual({ success: true, tournamentId: T });
    expect(db.changes().length).toBe(before);
  });

  it("no response carries the token or anyone's account id", async () => {
    const responses: unknown[] = [];
    for (const caller of [JOINER, HOST, JUDGE, PLAYER, NONAME, null]) {
      as(caller);
      responses.push(await getJudgeInviteAction(TOKEN_T), await acceptJudgeInviteAction(TOKEN_T));
    }
    const text = JSON.stringify(responses);
    for (const secret of [TOKEN_T, inviteTokenHash(TOKEN_T), HOST, JOINER, JUDGE, PLAYER, NONAME]) {
      expect(text).not.toContain(secret);
    }
  });
});

// ─── Blocks ───────────────────────────────────────────────────────────

describe("removal blocks", () => {
  it("after a removal the link answers blocked; adding them by username lifts it", async () => {
    as(JOINER);
    await acceptJudgeInviteAction(TOKEN_T);
    as(HOST);
    expect(await removeJudgeAction(T, JOINER)).toEqual({ success: true });
    as(JOINER);
    expect(await openState(TOKEN_T)).toBe("blocked");
    as(HOST);
    expect((await addJudgeAction(T, "joiner")).success).toBe(true);
    expect(db.rows("tournament_judge_blocks")).toEqual([]);
    as(JOINER);
    expect(await openState(TOKEN_T)).toBe("already_judge");
  });

  it("a failed block write removes nothing", async () => {
    db.failingWrites.add("tournament_judge_blocks");
    as(HOST);
    expect(await removeJudgeAction(T, JUDGE)).toEqual({ success: false, error: "failed" });
    expect(judgeRow(T, JUDGE)).toBeDefined();
  });

  it("a new add clears this event's block only", async () => {
    db.rows("tournament_judge_blocks").push({ tournament_id: T, user_id: JOINER }, { tournament_id: T2, user_id: JOINER });
    as(HOST);
    expect((await addJudgeAction(T, "joiner")).success).toBe(true);
    expect(db.rows("tournament_judge_blocks")).toEqual([{ tournament_id: T2, user_id: JOINER }]);
  });

  it("an add of someone already judging clears their block too", async () => {
    db.rows("tournament_judge_blocks").push({ tournament_id: T, user_id: JUDGE });
    as(HOST);
    expect((await addJudgeAction(T, "judgy")).success).toBe(true);
    expect(db.rows("tournament_judge_blocks")).toEqual([]);
  });

  it("a failed block clear doesn't fail the add", async () => {
    db.rows("tournament_judge_blocks").push({ tournament_id: T, user_id: JOINER });
    // The block delete is the add's only write to that table; the judge upsert must still go through.
    db.failingWrites.add("tournament_judge_blocks");
    as(HOST);
    expect((await addJudgeAction(T, "joiner")).success).toBe(true);
    expect(judgeRow(T, JOINER)).toBeDefined();
  });

  it("leaving on one's own writes no block", async () => {
    as(JUDGE);
    expect(await leaveJudgingAction(T)).toEqual({ success: true });
    expect(db.rows("tournament_judge_blocks")).toEqual([]);
    expect(await openState(TOKEN_T)).toBe("ok");
  });

  it("a blocked account stays blocked after the host resets the link", async () => {
    db.rows("tournament_judge_blocks").push({ tournament_id: T, user_id: JOINER });
    as(HOST);
    const { token } = await newJudgeLinkAction(T);
    as(JOINER);
    expect(await openState(token)).toBe("blocked");
  });
});

// ─── A1: a link judge who then joins as a player ──────────────────────

describe("a link judge who then joins as a player", () => {
  const P_JOINER = "c1111111-1111-4111-8111-111111111111";

  async function joinByLinkThenPlay() {
    as(JOINER);
    expect(await acceptJudgeInviteAction(TOKEN_T)).toEqual({ success: true, tournamentId: T });
    // The join-by-code path never looks at judges: the seat arrives after the judge row.
    db.rows("participants").push({ id: P_JOINER, tournament_id: T, name: "Joiner", user_id: JOINER, dropped_out: false });
  }

  it("loses the lists: the judge page says playing, submissions are refused, the Judging list drops it", async () => {
    await joinByLinkThenPlay();
    as(JOINER);
    expect(await getJudgeViewAction(T)).toEqual({ success: false, error: "playing" });
    expect(await getSubmissionAction(T, P1)).toEqual({ success: false, error: "not_found" });
    expect(await listJudgingAction()).toEqual({ success: true, events: [] });
    expect(db.reads.filter((r) => r.client === "admin" && r.table === "tournament_deck_submissions")).toEqual([]);
  });

  it("the host's row shows joined by link and playing", async () => {
    await joinByLinkThenPlay();
    as(HOST);
    const r = await listJudgesAction(T);
    expect(r.judges.find((j) => j.userId === JOINER)).toEqual({
      userId: JOINER, username: "joiner", isPlayer: true, accepted: true, viaLink: true,
    });
  });

  it("the host adding them by username is warned, and Add anyway restores access", async () => {
    await joinByLinkThenPlay();
    as(HOST);
    expect(await addJudgeAction(T, "joiner")).toEqual({ success: false, error: "is_player", username: "joiner" });
    expect(judgeRow(T, JOINER)!.via_link).toBe(true);

    expect(await addJudgeAction(T, "joiner", { allowPlayer: true })).toEqual({
      success: true,
      judge: { userId: JOINER, username: "joiner", isPlayer: true, accepted: true, viaLink: false },
    });
    expect(judgeRow(T, JOINER)!.via_link).toBe(false);

    as(JOINER);
    expect((await getJudgeViewAction(T)).success).toBe(true);
    expect((await getSubmissionAction(T, P1)).success).toBe(true);
    expect((await listJudgingAction()).events.map((e) => e.id)).toEqual([T]);
  });

  it("a judge the host added by username who later plays keeps access, as in #815", async () => {
    db.rows("participants").push({ id: "pj", tournament_id: T, name: "Judge", user_id: JUDGE, dropped_out: false });
    as(JUDGE);
    expect((await getJudgeViewAction(T)).success).toBe(true);
    expect((await getSubmissionAction(T, P1)).success).toBe(true);
  });

  it("a seat in another event doesn't cut a link judge's access", async () => {
    // JOINER plays in T2 (seeded) and judges T by link. T has started, so the link judge sees its lists.
    db.rows("tournaments")[0].has_started = true;
    as(JOINER);
    await acceptJudgeInviteAction(TOKEN_T);
    expect((await getJudgeViewAction(T)).success).toBe(true);
    expect((await listJudgingAction()).events.map((e) => e.id)).toEqual([T]);
  });

  it("a seat drops only an event the person joined by link", async () => {
    // JUDGE was added to T by name and plays there; they also joined T2 by link and don't play there.
    db.rows("participants").push({ id: "pj", tournament_id: T, name: "Judge", user_id: JUDGE, dropped_out: false });
    db.rows("tournament_judges")[0].accepted_at = "2026-12-06T07:30:00Z";
    db.rows("tournament_judges").push({ tournament_id: T2, user_id: JUDGE, accepted_at: "2026-12-06T07:40:00Z", via_link: true });
    as(JUDGE);
    expect((await listJudgingAction()).events.map((e) => e.id)).toEqual([T, T2]);
  });

  it("adding a link judge who doesn't play clears the link mark in this event only", async () => {
    as(JOINER);
    await acceptJudgeInviteAction(TOKEN_T);
    // Their link row in T2 (the tournament filter) and another link judge of T (the user filter) keep the mark.
    db.rows("tournament_judges").push(
      { tournament_id: T2, user_id: JOINER, accepted_at: "2026-12-06T08:00:00Z", via_link: true },
      { tournament_id: T, user_id: OTHER_JUDGE, accepted_at: "2026-12-06T08:00:00Z", via_link: true },
    );
    as(HOST);
    const before = db.changes().length;
    expect(await addJudgeAction(T, "joiner")).toEqual({
      success: true,
      judge: { userId: JOINER, username: "joiner", isPlayer: false, accepted: true, viaLink: false },
    });
    expect(judgeRow(T, JOINER)!.via_link).toBe(false);
    expect(judgeRow(T2, JOINER)!.via_link).toBe(true);
    expect(judgeRow(T, OTHER_JUDGE)!.via_link).toBe(true);
    expect(db.changes().slice(before)).toEqual([{ client: "admin", table: "tournament_judges", op: "update", affected: 1 }]);
  });
});

// ─── A link judge sees lists only once the event has started ──────────
//
// Lists are handed in as players join, before the start, and registration closes at the start. So a link judge
// who could read before the start could read every list and then register; one who can read only after the
// start can never register.

describe("a link judge before the event starts", () => {
  const P_JOINER = "c2222222-2222-4222-8222-222222222222";
  const start = () => {
    db.rows("tournaments")[0].has_started = true;
  };
  const seat = () =>
    db.rows("participants").push({ id: P_JOINER, tournament_id: T, name: "Joiner", user_id: JOINER, dropped_out: false });
  const listsRead = () => db.reads.filter((r) => r.client === "admin" && r.table === "tournament_deck_submissions");

  it("is refused: the judge page waits for the start, and submissions are refused", async () => {
    as(JOINER);
    expect(await acceptJudgeInviteAction(TOKEN_T)).toEqual({ success: true, tournamentId: T });
    expect(await getJudgeViewAction(T)).toEqual({ success: false, error: "not_started" });
    expect(await getSubmissionAction(T, P1)).toEqual({ success: false, error: "not_found" });
    expect(listsRead()).toEqual([]);
  });

  it("sees the lists once the host starts the event", async () => {
    as(JOINER);
    await acceptJudgeInviteAction(TOKEN_T);
    start();
    expect((await getJudgeViewAction(T)).success).toBe(true);
    expect((await getSubmissionAction(T, P1)).success).toBe(true);
  });

  it("accepting after the start gives access at once", async () => {
    start();
    as(JOINER);
    await acceptJudgeInviteAction(TOKEN_T);
    expect((await getJudgeViewAction(T)).success).toBe(true);
  });

  it("the Judging list shows the event, marked as opening at the start", async () => {
    as(JOINER);
    await acceptJudgeInviteAction(TOKEN_T);
    expect((await listJudgingAction()).events).toEqual([
      expect.objectContaining({ id: T, hasStarted: false, listsAtStart: true }),
    ]);
    start();
    expect((await listJudgingAction()).events).toEqual([
      expect.objectContaining({ id: T, hasStarted: true, listsAtStart: false }),
    ]);
  });

  it("a judge the host added by username sees lists before the start, as in #815", async () => {
    as(JUDGE);
    expect((await getJudgeViewAction(T)).success).toBe(true);
    expect((await getSubmissionAction(T, P1)).success).toBe(true);
    // Accepted on that first view; their Judging list row isn't marked.
    expect((await listJudgingAction()).events).toEqual([expect.objectContaining({ id: T, listsAtStart: false })]);
  });

  it("accept, try to read, stop judging, register: never a reader, before or after the start", async () => {
    as(JOINER);
    await acceptJudgeInviteAction(TOKEN_T);
    expect(await getJudgeViewAction(T)).toEqual({ success: false, error: "not_started" });
    expect(await getSubmissionAction(T, P1)).toEqual({ success: false, error: "not_found" });
    expect(await leaveJudgingAction(T)).toEqual({ success: true });
    seat(); // registers by code before the start: registration is still open
    expect(await getJudgeViewAction(T)).toEqual({ success: false, error: "not_found" });
    expect(await getSubmissionAction(T, P1)).toEqual({ success: false, error: "not_found" });
    expect(await openState(TOKEN_T)).toBe("is_player");
    expect(await acceptJudgeInviteAction(TOKEN_T)).toEqual({ success: false, error: "is_player" });
    start();
    expect(await getJudgeViewAction(T)).toEqual({ success: false, error: "not_found" });
    expect(await getSubmissionAction(T, P1)).toEqual({ success: false, error: "not_found" });
    expect(listsRead()).toEqual([]);
  });

  it("accept, register without leaving, then the start: refused as a player throughout", async () => {
    as(JOINER);
    await acceptJudgeInviteAction(TOKEN_T);
    seat();
    expect(await getJudgeViewAction(T)).toEqual({ success: false, error: "playing" });
    start();
    expect(await getJudgeViewAction(T)).toEqual({ success: false, error: "playing" });
    expect(await getSubmissionAction(T, P1)).toEqual({ success: false, error: "not_found" });
    expect(await listJudgingAction()).toEqual({ success: true, events: [] });
    expect(listsRead()).toEqual([]);
  });

  it("the host's panel says whether the event has started", async () => {
    as(JOINER);
    await acceptJudgeInviteAction(TOKEN_T);
    as(HOST);
    const r = await listJudgesAction(T);
    expect(r.eventStarted).toBe(false);
    expect(r.judges.find((j) => j.userId === JOINER)).toMatchObject({ viaLink: true, isPlayer: false });
  });
});

// ─── The host lets a link judge in, by the row's user id ──────────────

describe("letJudgeInAction", () => {
  async function linkJudge(userId: string, opts: { plays?: boolean } = {}) {
    db.rows("tournament_judges").push({
      tournament_id: T, user_id: userId, added_by: HOST, created_at: "2026-12-06T08:00:00Z",
      accepted_at: "2026-12-06T08:00:00Z", via_link: true,
    });
    if (opts.plays) {
      db.rows("participants").push({ id: `p-${userId}`, tournament_id: T, name: "Seat", user_id: userId, dropped_out: false });
    }
  }

  it("before the start: clears the link mark in this event only, and the judge sees lists at once", async () => {
    await linkJudge(JOINER);
    // Their link row in T2 (the tournament filter) and another link judge of T (the user filter) keep the mark.
    db.rows("tournament_judges").push(
      { tournament_id: T2, user_id: JOINER, accepted_at: "2026-12-06T08:00:00Z", via_link: true },
      { tournament_id: T, user_id: OTHER_JUDGE, accepted_at: "2026-12-06T08:00:00Z", via_link: true },
    );
    as(HOST);
    const before = db.changes().length;
    expect(await letJudgeInAction(T, JOINER)).toEqual({
      success: true,
      judge: { userId: JOINER, username: "joiner", isPlayer: false, accepted: true, viaLink: false },
    });
    expect(judgeRow(T, JOINER)!.via_link).toBe(false);
    expect(judgeRow(T2, JOINER)!.via_link).toBe(true);
    expect(judgeRow(T, OTHER_JUDGE)!.via_link).toBe(true);
    expect(db.changes().slice(before)).toEqual([{ client: "admin", table: "tournament_judges", op: "update", affected: 1 }]);
    as(JOINER);
    expect((await getJudgeViewAction(T)).success).toBe(true);
    expect((await getSubmissionAction(T, P1)).success).toBe(true);
  });

  it("a link judge who plays: the player warning, nothing written; with allowPlayer, access", async () => {
    await linkJudge(JOINER, { plays: true });
    as(HOST);
    expect(await letJudgeInAction(T, JOINER)).toEqual({ success: false, error: "is_player" });
    expect(judgeRow(T, JOINER)!.via_link).toBe(true);
    expect(db.changes()).toEqual([]);
    expect(await letJudgeInAction(T, JOINER, { allowPlayer: true })).toEqual({
      success: true,
      judge: { userId: JOINER, username: "joiner", isPlayer: true, accepted: true, viaLink: false },
    });
    as(JOINER);
    expect((await getJudgeViewAction(T)).success).toBe(true);
  });

  it("works for a link judge with no username, playing or not", async () => {
    await linkJudge(NONAME, { plays: true });
    as(HOST);
    expect(await letJudgeInAction(T, NONAME)).toEqual({ success: false, error: "is_player" });
    expect(await letJudgeInAction(T, NONAME, { allowPlayer: true })).toEqual({
      success: true,
      judge: { userId: NONAME, username: null, isPlayer: true, accepted: true, viaLink: false },
    });
    as(NONAME);
    expect((await getJudgeViewAction(T)).success).toBe(true);
  });

  it("clears that person's block in this event, as every add does", async () => {
    await linkJudge(JOINER);
    db.rows("tournament_judge_blocks").push({ tournament_id: T, user_id: JOINER }, { tournament_id: T2, user_id: JOINER });
    as(HOST);
    expect((await letJudgeInAction(T, JOINER)).success).toBe(true);
    expect(db.rows("tournament_judge_blocks")).toEqual([{ tournament_id: T2, user_id: JOINER }]);
  });

  it("a judge the host already chose: success, nothing changed", async () => {
    as(HOST);
    expect(await letJudgeInAction(T, JUDGE)).toEqual({
      success: true,
      judge: { userId: JUDGE, username: "judgy", isPlayer: false, accepted: false, viaLink: false },
    });
    expect(db.changes()).toEqual([]);
  });

  it("someone who isn't a judge of this event: not_found, nothing written", async () => {
    as(HOST);
    // JUDGE_T2 judges T2 only.
    expect(await letJudgeInAction(T, JUDGE_T2)).toEqual({ success: false, error: "not_found" });
    expect(await letJudgeInAction(T, STRANGER)).toEqual({ success: false, error: "not_found" });
    expect(db.writes).toEqual([]);
  });

  it.each([
    ["signed out", null],
    ["a stranger", STRANGER],
    ["a judge of this event", JUDGE],
    ["the link judge themselves", JOINER],
    ["another event's host", OTHER_HOST],
  ])("%s: not_found, nothing written", async (_label, caller) => {
    await linkJudge(JOINER);
    as(caller);
    expect(await letJudgeInAction(T, JOINER)).toEqual({ success: false, error: "not_found" });
    expect(await letJudgeInAction(T, JOINER, { allowPlayer: true })).toEqual({ success: false, error: "not_found" });
    expect(db.writes).toEqual([]);
    expect(judgeRow(T, JOINER)!.via_link).toBe(true);
  });

  it("malformed ids: refused without throwing, nothing written", async () => {
    as(HOST);
    for (const bad of [undefined, null, 42, {}, "u1", `${JOINER}x`]) {
      expect(await letJudgeInAction(T, bad as any)).toEqual({ success: false, error: "not_found" });
      expect(await letJudgeInAction(bad as any, JOINER)).toEqual({ success: false, error: "not_found" });
    }
    expect(db.writes).toEqual([]);
  });

  it("a failed update: failed, and the mark stays", async () => {
    await linkJudge(JOINER);
    db.failingWrites.add("tournament_judges");
    as(HOST);
    expect(await letJudgeInAction(T, JOINER)).toEqual({ success: false, error: "failed" });
    expect(judgeRow(T, JOINER)!.via_link).toBe(true);
  });
});
