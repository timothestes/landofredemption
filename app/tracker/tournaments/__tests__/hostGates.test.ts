import { describe, it, expect, vi, beforeEach } from "vitest";
import { FakeDb } from "./_fakeSupabase";

// Publish, unpublish and the results toggle prove host authority with requireHost
// before anything else (design 2026-12-05 §6.2). Their only gate used to be a
// user-scoped read; today the SELECT policies show those rows to the host alone,
// but a wider policy later would have let anyone delete or publish copies.

let userClient: any = null;
let adminClient: any = null;
vi.mock("@/utils/supabase/server", () => ({ createClient: vi.fn(async () => userClient) }));
vi.mock("@/lib/pricing/supabase-admin", () => ({ getSupabaseAdmin: vi.fn(() => adminClient) }));

// Kept out of the import graph: they reach the card catalog or are not under test here.
const mockBuildState = vi.fn();
vi.mock("@/utils/tournament/stateAdapter", () => ({ buildStateFromSupabase: (...a: any[]) => mockBuildState(...a) }));
vi.mock("@/lib/tournament/standings", () => ({ computeFinalStandings: () => [] }));
vi.mock("@/lib/tournament/deckSubmission", () => ({
  buildDeckSubmission: vi.fn(),
  cleanSnapshotCards: vi.fn(),
  checkSnapshotCards: vi.fn(),
}));
vi.mock("@/utils/deckcheck", () => ({ checkDeck: vi.fn() }));
vi.mock("@/lib/tournament/joinCodes", () => ({ generateJoinCode: vi.fn() }));

import {
  publishTournamentDecklistsAction,
  unpublishTournamentDecklistsAction,
  setResultsPublishedAction,
} from "../actions";

const SYSTEM = "a0a8e980-f372-4ebd-be25-d2f26507e98f";
const T = "11111111-1111-4111-8111-111111111111";
const HOST = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function seed() {
  return new FakeDb({
    tournaments: [{ id: T, host_id: HOST, name: "Spring Open", decklists_published: true, results_published: true }],
    participants: [{ id: "p1", tournament_id: T, name: "Ann", place: 1 }],
    tournament_decklists: [{ id: "dl1", tournament_id: T, participant_id: "p1", deck_id: "d1", published_deck_id: "copy1" }],
    decks: [
      { id: "d1", user_id: "player", visibility: "private", name: "Ann's deck" },
      { id: "copy1", user_id: SYSTEM, visibility: "public", name: "Ann - 1st Place - Spring Open" },
    ],
    deck_cards: [{ deck_id: "copy1", card_name: "Card", quantity: 1, zone: "main" }],
    tournament_deck_submissions: [{ id: "s1", tournament_id: T, participant_id: "p1", deck_snapshot: { deckName: "x", deckFormat: "", cards: [] } }],
  });
}

let db: FakeDb;
function as(userId: string | null) {
  userClient = db.user(userId);
  adminClient = db.admin();
}

beforeEach(() => {
  vi.clearAllMocks();
  db = seed();
});

describe.each([
  ["signed in, not the host", OTHER],
  ["signed out", null],
])("refused when %s", (_label, caller) => {
  beforeEach(() => as(caller));

  it("publishTournamentDecklistsAction: not_found, no admin access, nothing written", async () => {
    const r = await publishTournamentDecklistsAction(T, "Limited");
    expect(r).toEqual({ success: false, error: "not_found" });
    expect(db.reads.filter((x) => x.client === "admin")).toEqual([]);
    expect(db.writes).toEqual([]);
  });

  it("unpublishTournamentDecklistsAction: not_found, the public copy stays", async () => {
    const r = await unpublishTournamentDecklistsAction(T);
    expect(r).toEqual({ success: false, error: "not_found" });
    expect(db.reads.filter((x) => x.client === "admin")).toEqual([]);
    expect(db.writes).toEqual([]);
    expect(db.rows("decks").map((d) => d.id)).toContain("copy1");
  });

  it("unpublishTournamentDecklistsAction: refused even where the link rows would be readable", async () => {
    // A future, wider SELECT policy: the caller's client sees every link row. The tournament row itself
    // still shows to its host alone, so the host check keeps failing for this caller.
    const realUser = db.user(caller);
    userClient = {
      auth: realUser.auth,
      from: (table: string) => (table === "tournaments" ? realUser.from(table) : db.admin().from(table)),
    };
    const r = await unpublishTournamentDecklistsAction(T);
    expect(r).toEqual({ success: false, error: "not_found" });
    expect(db.changes()).toEqual([]);
    expect(db.rows("decks").map((d) => d.id)).toContain("copy1");
  });

  it("setResultsPublishedAction: not_found instead of a silent success", async () => {
    const r = await setResultsPublishedAction(T, false);
    expect(r).toEqual({ success: false, error: "not_found" });
    expect(db.writes).toEqual([]);
    expect(mockBuildState).not.toHaveBeenCalled();
  });

  it("refuses arguments that are not a tournament id without throwing", async () => {
    await expect(publishTournamentDecklistsAction(undefined as any, "Limited")).resolves.toMatchObject({ success: false });
    await expect(unpublishTournamentDecklistsAction({} as any)).resolves.toMatchObject({ success: false });
    await expect(setResultsPublishedAction(42 as any, true)).resolves.toMatchObject({ success: false });
    expect(db.changes()).toEqual([]);
  });
});

describe("the host still can", () => {
  beforeEach(() => as(HOST));

  it("unpublish: the copy and its cards are deleted and the flag is cleared", async () => {
    const r = await unpublishTournamentDecklistsAction(T);
    expect(r).toEqual({ success: true });
    expect(db.rows("decks").map((d) => d.id)).toEqual(["d1"]);
    expect(db.rows("deck_cards")).toEqual([]);
    expect(db.rows("tournament_decklists")[0].published_deck_id).toBeNull();
    expect(db.rows("tournaments")[0].decklists_published).toBe(false);
  });

  it("turn results off", async () => {
    const r = await setResultsPublishedAction(T, false);
    expect(r).toEqual({ success: true });
    expect(db.rows("tournaments")[0].results_published).toBe(false);
  });
});
