import { describe, it, expect, vi, beforeEach } from "vitest";
import { FakeDb } from "./_fakeSupabase";

// Judges (design 2026-12-05). Every test runs against seeded in-memory tables
// whose filters are really applied, so a query that loses its tournament or
// participant filter returns another event's rows and fails here.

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
  getJudgeViewAction,
  listJudgesAction,
  addJudgeAction,
  removeJudgeAction,
  listJudgingAction,
  leaveJudgingAction,
} from "../judge-actions";
import {
  getSubmissionAction,
  publishTournamentDecklistsAction,
  unpublishTournamentDecklistsAction,
  detachDeckFromParticipantAction,
  refreshFinalPlacesAction,
  recheckAllSubmissionsAction,
  getJoinStatsAction,
  deleteTournamentAction,
  loadTournamentDecklistsAction,
} from "../actions";

const T = "11111111-1111-4111-8111-111111111111";
const T2 = "22222222-2222-4222-8222-222222222222";
const T3 = "33333333-3333-4333-8333-333333333333";
const HOST = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_HOST = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const JUDGE = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const JUDGE_T2 = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const PLAYER = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const NEWCOMER = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const STRANGER = "99999999-9999-4999-8999-999999999999";
const P1 = "a1111111-1111-4111-8111-111111111111";
const P2 = "a2222222-2222-4222-8222-222222222222";
const P3 = "a3333333-3333-4333-8333-333333333333";
const P_T2 = "b1111111-1111-4111-8111-111111111111";

const snapshot = (deckName: string, main: number, reserve = 0) => ({
  deckName,
  deckFormat: "Limited",
  cards: [
    { name: "Main Card", set: "Pi", imgFile: "m.jpg", quantity: main, zone: "main" },
    ...(reserve ? [{ name: "Reserve Card", set: "Pi", imgFile: "r.jpg", quantity: reserve, zone: "reserve" }] : []),
  ],
});

function seed() {
  return new FakeDb({
    tournaments: [
      {
        id: T, host_id: HOST, name: "Dec 5, 2026 Regional Type 1 Tournament", category: "Type 1",
        deck_format: "Limited", has_started: true, has_ended: false, current_round: 3, n_rounds: 6,
        created_at: "2026-12-05T09:00:00Z", decklists_published: false,
      },
      {
        id: T2, host_id: OTHER_HOST, name: "Nov 1, 2026 Type 2 Tournament", category: "Type 2",
        deck_format: "T2", has_started: false, has_ended: false, current_round: null, n_rounds: null,
        created_at: "2026-11-01T09:00:00Z", decklists_published: false,
      },
      {
        id: T3, host_id: OTHER_HOST, name: "Unofficial", category: null, deck_format: "Other",
        has_started: false, has_ended: false, current_round: null, n_rounds: null,
        created_at: "2026-12-06T09:00:00Z", decklists_published: false,
      },
    ],
    participants: [
      { id: P1, tournament_id: T, name: "Bob Brown", user_id: PLAYER, dropped_out: false, place: null },
      { id: P2, tournament_id: T, name: "alice anderson", user_id: null, dropped_out: false, place: null },
      { id: P3, tournament_id: T, name: "Carl Cole", user_id: null, dropped_out: true, place: null },
      { id: P_T2, tournament_id: T2, name: "Someone Else", user_id: null, dropped_out: false, place: null },
    ],
    tournament_deck_submissions: [
      {
        id: "s1", tournament_id: T, participant_id: P1, deck_id: "deck-1", submitted_by: PLAYER, source: "player",
        deck_snapshot: snapshot("Babylon Reborn", 56, 10), is_legal: false,
        deckcheck_issues: [{ type: "error", message: "Too many copies" }], submitted_at: "2026-12-05T08:00:00Z",
      },
      {
        id: "s3", tournament_id: T, participant_id: P3, deck_id: null, submitted_by: HOST, source: "host",
        deck_snapshot: snapshot("Seven Seals", 50), is_legal: true, deckcheck_issues: null,
        submitted_at: "2026-12-05T08:30:00Z",
      },
      {
        id: "sx", tournament_id: T2, participant_id: P_T2, deck_id: "deck-x", submitted_by: STRANGER, source: "player",
        deck_snapshot: snapshot("Other Event Deck", 100), is_legal: true, deckcheck_issues: null,
        submitted_at: "2026-11-01T08:00:00Z",
      },
    ],
    tournament_decklists: [
      { id: "dl1", tournament_id: T, participant_id: P1, deck_id: "deck-1", published_deck_id: null },
    ],
    tournament_judges: [
      { tournament_id: T, user_id: JUDGE, added_by: HOST, created_at: "2026-12-05T07:00:00Z", accepted_at: null },
      { tournament_id: T2, user_id: JUDGE_T2, added_by: OTHER_HOST, created_at: "2026-11-01T07:00:00Z", accepted_at: "2026-11-01T07:30:00Z" },
    ],
    profiles: [
      { id: HOST, username: "hosty" },
      { id: JUDGE, username: "judgy" },
      { id: JUDGE_T2, username: "elsewhere" },
      { id: PLAYER, username: "bobby" },
      { id: NEWCOMER, username: "alice" },
      { id: STRANGER, username: "axb" },
    ],
    decks: [{ id: "deck-1", user_id: PLAYER, visibility: "private", name: "Babylon Reborn" }],
  });
}

let db: FakeDb;
function as(userId: string | null) {
  userClient = db.user(userId);
  adminClient = db.admin();
}
const adminReadsOf = (...tables: string[]) => db.reads.filter((r) => r.client === "admin" && tables.includes(r.table));

beforeEach(() => {
  vi.clearAllMocks();
  db = seed();
});

// ─── Arguments ─────────────────────────────────────────────────────────

describe("every judge action refuses malformed arguments without throwing", () => {
  const BAD = [undefined, null, 42, {}, [], "t1", `${T}x`];

  it("as the host", async () => {
    as(HOST);
    for (const bad of BAD) {
      expect((await getJudgeViewAction(bad as any)).success).toBe(false);
      expect((await listJudgesAction(bad as any)).success).toBe(false);
      expect((await addJudgeAction(bad as any, "alice")).success).toBe(false);
      expect((await addJudgeAction(T, bad as any)).success).toBe(false);
      expect((await removeJudgeAction(bad as any, JUDGE)).success).toBe(false);
      expect((await removeJudgeAction(T, bad as any)).success).toBe(false);
      expect((await leaveJudgingAction(bad as any)).success).toBe(false);
    }
    expect(db.changes()).toEqual([]);
  });
});

// ─── getJudgeViewAction ───────────────────────────────────────────────

describe("getJudgeViewAction", () => {
  it.each([
    ["signed out", null],
    ["a signed-in stranger", STRANGER],
    ["the judge of another tournament", JUDGE_T2],
    ["another tournament's host", OTHER_HOST],
  ])("%s: not_found, and no roster or submission is read", async (_label, caller) => {
    as(caller);
    expect(await getJudgeViewAction(T)).toEqual({ success: false, error: "not_found" });
    expect(adminReadsOf("participants", "tournament_deck_submissions")).toEqual([]);
    expect(db.changes()).toEqual([]);
  });

  it("a judge sees this event's players only, sorted, dropped last, with list summaries", async () => {
    as(JUDGE);
    const r = await getJudgeViewAction(T);
    expect(r.success).toBe(true);
    expect(r.view.viewer).toBe("judge");
    expect(r.view.event).toEqual({
      name: "Dec 5, 2026 Regional Type 1 Tournament",
      formatLabel: "Limited",
      hasStarted: true,
      hasEnded: false,
      currentRound: 3,
      nRounds: 6,
    });
    expect(r.view.players).toEqual([
      { participantId: P2, name: "alice anderson", dropped: false, list: null },
      // Main deck only: the 10 reserve cards don't count.
      { participantId: P1, name: "Bob Brown", dropped: false, list: { deckName: "Babylon Reborn", mainCount: 56, isLegal: false } },
      { participantId: P3, name: "Carl Cole", dropped: true, list: { deckName: "Seven Seals", mainCount: 50, isLegal: true } },
    ]);
  });

  it("the payload carries no cards, account ids, deck ids or host id", async () => {
    as(JUDGE);
    const text = JSON.stringify(await getJudgeViewAction(T));
    for (const key of ["cards", "user_id", "deck_id", "host_id", "submitted_by", PLAYER, HOST, "Other Event Deck"]) {
      expect(text).not.toContain(key);
    }
  });

  it("the first load stamps acceptance on the caller's row only; later loads write nothing", async () => {
    // Rows each filter must keep out: another unaccepted judge of T (the user filter), and the
    // caller's own unaccepted row in another event (the tournament filter).
    db.rows("tournament_judges").push(
      { tournament_id: T, user_id: NEWCOMER, accepted_at: null },
      { tournament_id: T3, user_id: JUDGE, accepted_at: null },
    );
    as(JUDGE);
    await getJudgeViewAction(T);
    const judges = db.rows("tournament_judges");
    const row = (tournamentId: string, userId: string) =>
      judges.find((j) => j.tournament_id === tournamentId && j.user_id === userId)!;
    expect(row(T, JUDGE).accepted_at).toEqual(expect.any(String));
    expect(row(T, NEWCOMER).accepted_at).toBeNull();
    expect(row(T3, JUDGE).accepted_at).toBeNull();
    expect(row(T2, JUDGE_T2).accepted_at).toBe("2026-11-01T07:30:00Z");
    expect(db.changes()).toEqual([{ client: "admin", table: "tournament_judges", op: "update", affected: 1 }]);

    const before = db.writes.length;
    await getJudgeViewAction(T);
    expect(db.writes.length).toBe(before);
  });

  it("a failed acceptance stamp still returns the view", async () => {
    as(JUDGE);
    db.failingWrites.add("tournament_judges");
    const r = await getJudgeViewAction(T);
    expect(r.success).toBe(true);
    expect(r.view.players).toHaveLength(3);
  });

  it("the host gets the same view as viewer host, and nothing is written", async () => {
    as(HOST);
    const r = await getJudgeViewAction(T);
    expect(r.view.viewer).toBe("host");
    expect(r.view.players).toHaveLength(3);
    expect(db.changes()).toEqual([]);
  });

  it("an event with no format has no format label", async () => {
    db.rows("tournament_judges").push({ tournament_id: T3, user_id: JUDGE, accepted_at: "2026-12-06T00:00:00Z" });
    as(JUDGE);
    const r = await getJudgeViewAction(T3);
    expect(r.view.event.formatLabel).toBeNull();
    expect(r.view.players).toEqual([]);
  });
});

// ─── getSubmissionAction ──────────────────────────────────────────────

describe("getSubmissionAction (host or judge)", () => {
  it("a judge gets the list, its verdict and the event, but not who submitted it", async () => {
    as(JUDGE);
    const r = await getSubmissionAction(T, P1);
    expect(r.success).toBe(true);
    expect(r.submission).toMatchObject({
      isLegal: false,
      issues: [{ type: "error", message: "Too many copies" }],
      source: "player",
      submittedByUsername: null,
      eventName: "Dec 5, 2026 Regional Type 1 Tournament",
      eventFormat: "Limited",
    });
    expect(r.submission!.snapshot.deckName).toBe("Babylon Reborn");
    expect(adminReadsOf("profiles")).toEqual([]);
  });

  it("the host still gets the username", async () => {
    as(HOST);
    const r = await getSubmissionAction(T, P1);
    expect(r.submission!.submittedByUsername).toBe("bobby");
  });

  it.each([
    ["signed out", null],
    ["a stranger", STRANGER],
    ["the judge of another tournament", JUDGE_T2],
  ])("%s: not_found", async (_label, caller) => {
    as(caller);
    expect(await getSubmissionAction(T, P1)).toEqual({ success: false, error: "not_found" });
    expect(adminReadsOf("tournament_deck_submissions")).toEqual([]);
  });

  it("a judge of T asking for a participant of another tournament: not_found", async () => {
    as(JUDGE);
    expect(await getSubmissionAction(T, P_T2)).toEqual({ success: false, error: "not_found" });
  });
});

// ─── addJudgeAction ───────────────────────────────────────────────────

describe("addJudgeAction", () => {
  it.each([
    ["a stranger", STRANGER],
    ["a judge of this event", JUDGE],
    ["signed out", null],
  ])("%s cannot add judges", async (_label, caller) => {
    as(caller);
    expect(await addJudgeAction(T, "alice")).toEqual({ success: false, error: "not_found" });
    expect(db.writes).toEqual([]);
  });

  it("finds the account ignoring case, @ and spaces, and adds it unaccepted", async () => {
    as(HOST);
    const r = await addJudgeAction(T, "  @Alice ");
    expect(r).toEqual({
      success: true,
      judge: { userId: NEWCOMER, username: "alice", isPlayer: false, accepted: false, viaLink: false },
    });
    const row = db.rows("tournament_judges").find((j) => j.user_id === NEWCOMER);
    expect(row).toMatchObject({ tournament_id: T, added_by: HOST });
    expect(row!.accepted_at ?? null).toBeNull();
  });

  it("looks the profile up with the caller's client, not the admin client", async () => {
    as(HOST);
    await addJudgeAction(T, "alice");
    expect(adminReadsOf("profiles")).toEqual([]);
    expect(db.reads).toContainEqual({ client: "user", table: "profiles" });
  });

  it.each(["nobody", "a%", "", "   ", "a_b"])("%j: user_not_found, nothing written", async (name) => {
    as(HOST);
    // "a_b" must not reach "axb" through the LIKE wildcard.
    expect(await addJudgeAction(T, name)).toEqual({ success: false, error: "user_not_found" });
    expect(db.writes).toEqual([]);
  });

  it("the host's own account: is_host", async () => {
    as(HOST);
    expect(await addJudgeAction(T, "Hosty")).toEqual({ success: false, error: "is_host" });
    expect(db.writes).toEqual([]);
  });

  it("an existing judge: success, no row changed, acceptance kept", async () => {
    db.rows("tournament_judges")[0].accepted_at = "2026-12-05T07:30:00Z";
    as(HOST);
    const r = await addJudgeAction(T, "judgy");
    expect(r).toEqual({
      success: true,
      judge: { userId: JUDGE, username: "judgy", isPlayer: false, accepted: true, viaLink: false },
    });
    // The only write is the (empty) block clear every successful add makes.
    expect(db.changes()).toEqual([]);
    expect(db.writes.map((w) => `${w.table}:${w.op}`)).toEqual(["tournament_judge_blocks:delete"]);
  });

  it("caps an event at 20 judges, counting only that event's", async () => {
    // T at 19 (JUDGE plus 18); T2 full at 20 (JUDGE_T2 plus 19). T2's judges must not count toward T.
    for (let i = 0; i < 18; i++) {
      db.rows("tournament_judges").push({ tournament_id: T, user_id: `filler-t-${i}`, accepted_at: null });
    }
    for (let i = 0; i < 19; i++) {
      db.rows("tournament_judges").push({ tournament_id: T2, user_id: `filler-t2-${i}`, accepted_at: null });
    }
    as(HOST);
    expect((await addJudgeAction(T, "alice")).success).toBe(true);
    expect(db.rows("tournament_judges").filter((j) => j.tournament_id === T)).toHaveLength(20);

    // Now T is at 20: the next one is refused and nothing is written.
    const writesBefore = db.writes.length;
    expect(await addJudgeAction(T, "elsewhere")).toEqual({ success: false, error: "too_many_judges" });
    expect(db.writes.length).toBe(writesBefore);
    // Someone already judging is still a success at the cap, and no row changes.
    const changesBefore = db.changes().length;
    expect((await addJudgeAction(T, "judgy")).success).toBe(true);
    expect(db.changes().length).toBe(changesBefore);
  });

  it("a player in this event: is_player and nothing added until the host confirms", async () => {
    as(HOST);
    expect(await addJudgeAction(T, "bobby")).toEqual({ success: false, error: "is_player", username: "bobby" });
    expect(db.writes).toEqual([]);

    const r = await addJudgeAction(T, "bobby", { allowPlayer: true });
    expect(r).toEqual({
      success: true,
      judge: { userId: PLAYER, username: "bobby", isPlayer: true, accepted: false, viaLink: false },
    });
    expect(db.rows("tournament_judges").some((j) => j.tournament_id === T && j.user_id === PLAYER)).toBe(true);
  });

  it("a player in a different event is not a player here", async () => {
    // JUDGE_T2's account plays nowhere in T.
    db.rows("participants").push({ id: "pz", tournament_id: T2, name: "Elsewhere", user_id: JUDGE_T2, dropped_out: false });
    as(HOST);
    expect((await addJudgeAction(T, "elsewhere")).success).toBe(true);
  });
});

// ─── removeJudgeAction ───────────────────────────────────────────────

describe("removeJudgeAction", () => {
  beforeEach(() => {
    // JUDGE also judges T2 (the tournament filter), and T has a second judge (the user filter): removing JUDGE
    // from T must leave both alone.
    db.rows("tournament_judges").push(
      { tournament_id: T2, user_id: JUDGE, accepted_at: null },
      { tournament_id: T, user_id: NEWCOMER, accepted_at: null },
    );
  });

  it.each([
    ["a stranger", STRANGER],
    ["the judge themself", JUDGE],
    ["another event's host", OTHER_HOST],
  ])("%s: not_found, nothing deleted", async (_label, caller) => {
    as(caller);
    expect(await removeJudgeAction(T, JUDGE)).toEqual({ success: false, error: "not_found" });
    expect(db.changes()).toEqual([]);
  });

  it("the host removes that judge from this event only, blocking the link for them first", async () => {
    as(HOST);
    expect(await removeJudgeAction(T, JUDGE)).toEqual({ success: true });
    const left = db.rows("tournament_judges").map((j) => `${j.tournament_id}:${j.user_id}`);
    expect(left).toEqual([`${T2}:${JUDGE_T2}`, `${T2}:${JUDGE}`, `${T}:${NEWCOMER}`]);
    expect(db.changes()).toEqual([
      { client: "admin", table: "tournament_judge_blocks", op: "upsert", affected: 1 },
      { client: "admin", table: "tournament_judges", op: "delete", affected: 1 },
    ]);
    expect(db.rows("tournament_judge_blocks")).toEqual([{ tournament_id: T, user_id: JUDGE }]);
  });

  it("removing someone who isn't a judge succeeds and changes only the block", async () => {
    as(HOST);
    expect(await removeJudgeAction(T, STRANGER)).toEqual({ success: true });
    expect(db.changes()).toEqual([{ client: "admin", table: "tournament_judge_blocks", op: "upsert", affected: 1 }]);
  });
});

// ─── listJudgesAction ────────────────────────────────────────────────

describe("listJudgesAction", () => {
  it("not the host: not_found", async () => {
    as(JUDGE);
    expect(await listJudgesAction(T)).toEqual({
      success: false,
      error: "not_found",
      judges: [],
      linkToken: null,
      eventStarted: false,
      eventEnded: false,
    });
  });

  it("the host sees each judge with username, playing, accepted and link marks, in the order added", async () => {
    db.rows("tournament_judges").push(
      { tournament_id: T, user_id: PLAYER, created_at: "2026-12-05T07:10:00Z", accepted_at: "2026-12-05T07:20:00Z" },
      { tournament_id: T, user_id: STRANGER, created_at: "2026-12-05T06:00:00Z", accepted_at: null },
      { tournament_id: T, user_id: NEWCOMER, created_at: "2026-12-05T07:15:00Z", accepted_at: "2026-12-05T07:15:00Z", via_link: true },
    );
    db.rows("profiles").find((p) => p.id === STRANGER)!.username = null;
    as(HOST);
    const r = await listJudgesAction(T);
    expect(r).toEqual({
      success: true,
      judges: [
        { userId: STRANGER, username: null, isPlayer: false, accepted: false, viaLink: false },
        { userId: JUDGE, username: "judgy", isPlayer: false, accepted: false, viaLink: false },
        { userId: PLAYER, username: "bobby", isPlayer: true, accepted: true, viaLink: false },
        { userId: NEWCOMER, username: "alice", isPlayer: false, accepted: true, viaLink: true },
      ],
      linkToken: null,
      eventStarted: true,
      eventEnded: false,
    });
  });

  it("a failed read is a failure, never an empty list", async () => {
    db.failing.set("tournament_judges", { message: "boom" });
    as(HOST);
    expect((await listJudgesAction(T)).success).toBe(false);
  });
});

// ─── listJudgingAction ───────────────────────────────────────────────

describe("listJudgingAction", () => {
  it("signed out: an empty list, nothing read", async () => {
    as(null);
    expect(await listJudgingAction()).toEqual({ success: true, events: [] });
    expect(db.reads).toEqual([]);
  });

  it("only the caller's accepted events, newest first", async () => {
    db.rows("tournament_judges")[0].accepted_at = "2026-12-05T07:30:00Z";
    db.rows("tournament_judges").push(
      { tournament_id: T2, user_id: JUDGE, accepted_at: "2026-11-01T08:00:00Z" },
      // Added but never opened: not listed.
      { tournament_id: T3, user_id: JUDGE, accepted_at: null },
    );
    as(JUDGE);
    const r = await listJudgingAction();
    expect(r).toEqual({
      success: true,
      events: [
        { id: T, name: "Dec 5, 2026 Regional Type 1 Tournament", typeLabel: "Type 1", hasStarted: true, hasEnded: false, currentRound: 3, nRounds: 6, listsAtStart: false },
        { id: T2, name: "Nov 1, 2026 Type 2 Tournament", typeLabel: "Type 2", hasStarted: false, hasEnded: false, currentRound: null, nRounds: null, listsAtStart: false },
      ],
    });
  });

  it("an unaccepted invitation lists nothing", async () => {
    as(JUDGE);
    expect(await listJudgingAction()).toEqual({ success: true, events: [] });
  });

  it("falls back to the format label when an event has no category", async () => {
    db.rows("tournament_judges").push({ tournament_id: T3, user_id: JUDGE, accepted_at: "2026-12-06T10:00:00Z" });
    db.rows("tournaments").find((t) => t.id === T3)!.deck_format = "Paragon";
    as(JUDGE);
    const r = await listJudgingAction();
    expect(r.events[0]).toMatchObject({ id: T3, typeLabel: "Paragon" });
  });
});

// ─── leaveJudgingAction ──────────────────────────────────────────────

describe("leaveJudgingAction", () => {
  it("signed out: refused", async () => {
    as(null);
    expect(await leaveJudgingAction(T)).toEqual({ success: false, error: "not_found" });
    expect(db.writes).toEqual([]);
  });

  it("deletes the caller's own row in this event and nothing else", async () => {
    db.rows("tournament_judges").push(
      { tournament_id: T2, user_id: JUDGE, accepted_at: null },
      { tournament_id: T, user_id: PLAYER, accepted_at: null },
    );
    as(JUDGE);
    expect(await leaveJudgingAction(T)).toEqual({ success: true });
    const left = db.rows("tournament_judges").map((j) => `${j.tournament_id}:${j.user_id}`);
    expect(left).toEqual([`${T2}:${JUDGE_T2}`, `${T2}:${JUDGE}`, `${T}:${PLAYER}`]);
  });

  it("after leaving, a re-add is not listed until the link is opened again", async () => {
    db.rows("tournament_judges")[0].accepted_at = "2026-12-05T07:30:00Z";
    as(JUDGE);
    await leaveJudgingAction(T);
    as(HOST);
    await addJudgeAction(T, "judgy");
    as(JUDGE);
    expect((await listJudgingAction()).events).toEqual([]);
    await getJudgeViewAction(T);
    expect((await listJudgingAction()).events.map((e) => e.id)).toEqual([T]);
  });
});

// ─── Regression net: a judge row grants nothing else ─────────────────

// Run for a judge the host added by username and for one who joined by the invite link (design 2026-12-06 §8).
describe.each([
  ["added by username", JUDGE],
  ["who joined by link", NEWCOMER],
])("a judge %s stays out of host-only actions", (_label, caller) => {
  beforeEach(() => {
    db.rows("tournament_judges")[0].accepted_at = "2026-12-05T07:30:00Z";
    db.rows("tournament_judges").push({
      tournament_id: T, user_id: NEWCOMER, added_by: HOST, created_at: "2026-12-06T07:00:00Z",
      accepted_at: "2026-12-06T07:00:00Z", via_link: true,
    });
    db.rows("tournaments")[0].has_ended = true;
    db.rows("tournaments")[0].decklists_published = true;
    db.rows("tournament_decklists")[0].published_deck_id = "copy-1";
    db.rows("decks").push({ id: "copy-1", user_id: "a0a8e980-f372-4ebd-be25-d2f26507e98f", visibility: "public" });
    as(caller);
  });

  it("getJudgeViewAction serves them", async () => {
    const r = await getJudgeViewAction(T);
    expect(r.success).toBe(true);
    expect(r.view.viewer).toBe("judge");
  });

  it("publishTournamentDecklistsAction", async () => {
    expect((await publishTournamentDecklistsAction(T, "Limited")).success).toBe(false);
    expect(db.changes()).toEqual([]);
    expect(db.writes.filter((w) => w.client === "admin")).toEqual([]);
  });

  it("unpublishTournamentDecklistsAction", async () => {
    expect((await unpublishTournamentDecklistsAction(T)).success).toBe(false);
    expect(db.changes()).toEqual([]);
    expect(db.writes.filter((w) => w.client === "admin")).toEqual([]);
  });

  it("detachDeckFromParticipantAction", async () => {
    expect((await detachDeckFromParticipantAction(P1)).success).toBe(false);
    expect(db.changes()).toEqual([]);
    expect(db.writes.filter((w) => w.client === "admin")).toEqual([]);
  });

  it("refreshFinalPlacesAction", async () => {
    await refreshFinalPlacesAction(T);
    expect(db.changes()).toEqual([]);
    expect(db.writes.filter((w) => w.client === "admin")).toEqual([]);
    expect(db.reads.filter((r) => r.client === "admin")).toEqual([]);
  });

  it("recheckAllSubmissionsAction", async () => {
    expect(await recheckAllSubmissionsAction(T)).toEqual({ success: false, rechecked: 0, nowIllegal: 0, error: "not_found" });
    expect(db.writes).toEqual([]);
    expect(adminReadsOf("tournament_deck_submissions")).toEqual([]);
  });

  it("getJoinStatsAction", async () => {
    // Its refusal carries no error code: zero counts and success false.
    expect(await getJoinStatsAction(T)).toEqual({ success: false, joined: 0, submitted: 0, checked: 0 });
    expect(adminReadsOf("tournament_deck_submissions")).toEqual([]);
  });

  it("deleteTournamentAction", async () => {
    expect(await deleteTournamentAction(T)).toEqual({ success: false, error: "not_found" });
    expect(db.writes).toEqual([]);
    expect(db.rows("tournaments").map((t) => t.id)).toContain(T);
  });

  it("loadTournamentDecklistsAction", async () => {
    // A non-host gets the rows RLS shows them, none here, and no submissions merged in.
    expect(await loadTournamentDecklistsAction(T)).toEqual({ success: true, decklists: [] });
    expect(adminReadsOf("tournament_deck_submissions")).toEqual([]);
  });

  it("getSubmissionAction does serve the judge", async () => {
    expect((await getSubmissionAction(T, P1)).success).toBe(true);
  });
});
