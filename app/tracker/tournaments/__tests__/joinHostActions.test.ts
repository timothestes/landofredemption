import { describe, it, expect, vi, beforeEach } from "vitest";

// vi.mock specifiers MUST match the implementation's "@/"-aliased imports
// exactly or the mocks silently don't apply (see app/join/__tests__/actions.test.ts).

const mockGetUser = vi.fn();
let userClientImpl: any = null;
vi.mock("@/utils/supabase/server", () => ({
  createClient: vi.fn(async () => userClientImpl),
}));

let adminImpl: any = null;
vi.mock("@/lib/pricing/supabase-admin", () => ({
  getSupabaseAdmin: vi.fn(() => adminImpl),
}));

const mockBuildDeckSubmission = vi.fn();
const mockCleanSnapshotCards = vi.fn();
const mockCheckSnapshotCards = vi.fn();
vi.mock("@/lib/tournament/deckSubmission", () => ({
  buildDeckSubmission: (...args: any[]) => mockBuildDeckSubmission(...args),
  cleanSnapshotCards: (...args: any[]) => mockCleanSnapshotCards(...args),
  checkSnapshotCards: (...args: any[]) => mockCheckSnapshotCards(...args),
}));

const mockGenerateJoinCode = vi.fn();
vi.mock("@/lib/tournament/joinCodes", () => ({
  generateJoinCode: () => mockGenerateJoinCode(),
}));

const mockCheckDeck = vi.fn();
vi.mock("@/utils/deckcheck", () => ({
  checkDeck: (...args: any[]) => mockCheckDeck(...args),
}));

const mockBuildStateFromSupabase = vi.fn();
vi.mock("@/utils/tournament/stateAdapter", () => ({
  buildStateFromSupabase: (...args: any[]) => mockBuildStateFromSupabase(...args),
}));

const mockComputeFinalStandings = vi.fn();
vi.mock("@/lib/tournament/standings", () => ({
  computeFinalStandings: (...args: any[]) => mockComputeFinalStandings(...args),
}));

import { createClient } from "@/utils/supabase/server";
import {
  setQrJoinEnabledAction,
  updateJoinSettingsAction,
  setUnofficialFormatAction,
  getJoinStatsAction,
  attachDeckToParticipantAction,
  detachDeckFromParticipantAction,
  deleteTournamentAction,
  removeParticipantWithBlockAction,
  recheckAllSubmissionsAction,
  setResultsPublishedAction,
  publishTournamentDecklistsAction,
  refreshFinalPlacesAction,
  updateSubmissionAsHostAction,
} from "../actions";

const REDEMPTIONCCG_USER_ID = "a0a8e980-f372-4ebd-be25-d2f26507e98f";

// --- fake PostgREST chain builder --------------------------------------
// Every chain call returns the SAME node so the final resolved value can be
// configured directly on it (`_resp`) or via the terminal-method vi.fn's
// (`.single`/`.maybeSingle`), which support .mockResolvedValueOnce() for
// sequential-call scenarios (e.g. a retry loop).
function makeNode() {
  const node: any = { _resp: { data: null, error: null } };
  const self = () => node;
  node.select = vi.fn(self);
  node.eq = vi.fn(self);
  node.not = vi.fn(self);
  node.in = vi.fn(self);
  node.order = vi.fn(self);
  node.limit = vi.fn(self);
  node.update = vi.fn(self);
  node.delete = vi.fn(self);
  node.insert = vi.fn(self);
  node.upsert = vi.fn(self);
  node.single = vi.fn(async () => node._resp);
  node.maybeSingle = vi.fn(async () => node._resp);
  // Lets code `await` a chain that ends on .eq()/.update()/.delete()/.insert()/
  // .upsert() directly, without an explicit .single()/.maybeSingle().
  node.then = (resolve: any) => resolve(node._resp);
  return node;
}

function makeClient(tables: Record<string, ReturnType<typeof makeNode>>) {
  return {
    auth: { getUser: mockGetUser },
    from: vi.fn((table: string) => tables[table] ?? makeNode()),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  userClientImpl = null;
  adminImpl = null;
});

// ─── setQrJoinEnabledAction ─────────────────────────────────────────────

describe("setQrJoinEnabledAction", () => {
  it("non-host: zero-row update -> failure, no retry", async () => {
    const tournaments = makeNode();
    tournaments._resp = { data: null, error: null }; // RLS filtered out the row
    userClientImpl = makeClient({ tournaments });
    mockGenerateJoinCode.mockReturnValue("AAAAAA");

    const r = await setQrJoinEnabledAction("t1", true);

    expect(r).toEqual({ success: false, error: "not_found" });
    expect(tournaments.update).toHaveBeenCalledTimes(1);
  });

  it("23505 collision retries with a freshly generated code", async () => {
    const tournaments = makeNode();
    tournaments.maybeSingle
      .mockResolvedValueOnce({ data: null, error: { code: "23505", message: "duplicate key" } })
      .mockResolvedValueOnce({ data: { code: "CODE02" }, error: null });
    userClientImpl = makeClient({ tournaments });
    mockGenerateJoinCode.mockReturnValueOnce("CODE01").mockReturnValueOnce("CODE02");

    const r = await setQrJoinEnabledAction("t1", true);

    expect(r).toEqual({ success: true, code: "CODE02" });
    expect(mockGenerateJoinCode).toHaveBeenCalledTimes(2);
    expect(tournaments.update).toHaveBeenCalledTimes(2);
    expect(tournaments.update).toHaveBeenNthCalledWith(1, { code: "CODE01" });
    expect(tournaments.update).toHaveBeenNthCalledWith(2, { code: "CODE02" });
  });

  it("disabling clears the code", async () => {
    const tournaments = makeNode();
    tournaments._resp = { data: { code: null }, error: null };
    userClientImpl = makeClient({ tournaments });

    const r = await setQrJoinEnabledAction("t1", false);

    expect(r).toEqual({ success: true, code: null });
    expect(tournaments.update).toHaveBeenCalledWith({ code: null });
  });
});

// ─── updateJoinSettingsAction ───────────────────────────────────────────

// The format itself is not an input here — Tournament Settings (and the QR
// dialog's own format select) own it. What this action guarantees is the
// decklist rule, read from the PERSISTED category and format: a format means
// lists are deck-checked; no format still collects them unchecked, except at an
// official draft or sealed event, whose decks are built after joining.
describe("updateJoinSettingsAction", () => {
  // These three were refusals while a required list needed a format.
  it("accepts require_decklists=true with the persisted format 'Other': lists are collected unchecked", async () => {
    const tournaments = makeNode();
    tournaments._resp = { data: { category: null, deck_format: "Other" }, error: null };
    userClientImpl = makeClient({ tournaments });

    const r = await updateJoinSettingsAction("t1", { requireDecklists: true });

    expect(r).toEqual({ success: true });
    expect(tournaments.update).toHaveBeenCalledWith({ require_decklists: true });
  });

  it("accepts require_decklists=true when no format is set at all", async () => {
    const tournaments = makeNode();
    tournaments._resp = { data: { category: null, deck_format: null }, error: null };
    userClientImpl = makeClient({ tournaments });

    const r = await updateJoinSettingsAction("t1", { requireDecklists: true });

    expect(r).toEqual({ success: true });
    expect(tournaments.update).toHaveBeenCalledWith({ require_decklists: true });
  });

  it("accepts a stored format that only normalizes to 'Other' (e.g. 'Sealed') on an uncategorised event", async () => {
    const tournaments = makeNode();
    tournaments._resp = { data: { category: null, deck_format: "Sealed" }, error: null };
    userClientImpl = makeClient({ tournaments });

    const r = await updateJoinSettingsAction("t1", { requireDecklists: true });

    expect(r).toEqual({ success: true });
  });

  it("accepts require_decklists=true on an Unofficial event at Other", async () => {
    const tournaments = makeNode();
    tournaments._resp = { data: { category: "Unofficial", deck_format: "Other" }, error: null };
    userClientImpl = makeClient({ tournaments });

    const r = await updateJoinSettingsAction("t1", { requireDecklists: true });

    expect(r).toEqual({ success: true });
    expect(tournaments.update).toHaveBeenCalledWith({ require_decklists: true });
  });

  it("refuses a Booster Draft event: its decks are built after joining", async () => {
    const tournaments = makeNode();
    tournaments._resp = { data: { category: "Booster Draft", deck_format: "Other" }, error: null };
    userClientImpl = makeClient({ tournaments });

    const r = await updateJoinSettingsAction("t1", { requireDecklists: true });

    expect(r).toEqual({ success: false, error: "category_no_decklists" });
    expect(tournaments.update).not.toHaveBeenCalled();
  });

  // The old bypass: "Sealed" isn't the literal "Other" but normalizes to it.
  it("refuses a Sealed Deck event whose stored format only normalizes to 'Other'", async () => {
    const tournaments = makeNode();
    tournaments._resp = { data: { category: "Sealed Deck", deck_format: "Sealed" }, error: null };
    userClientImpl = makeClient({ tournaments });

    const r = await updateJoinSettingsAction("t1", { requireDecklists: true });

    expect(r).toEqual({ success: false, error: "category_no_decklists" });
    expect(tournaments.update).not.toHaveBeenCalled();
  });

  it("no row (not the host): not_found, nothing written", async () => {
    const tournaments = makeNode();
    tournaments._resp = { data: null, error: null };
    userClientImpl = makeClient({ tournaments });

    const r = await updateJoinSettingsAction("t1", { requireDecklists: true });

    expect(r).toEqual({ success: false, error: "not_found" });
    expect(tournaments.update).not.toHaveBeenCalled();
  });

  it("accepts require_decklists=true when a real format is persisted", async () => {
    const tournaments = makeNode();
    tournaments._resp = { data: { deck_format: "Limited" }, error: null };
    userClientImpl = makeClient({ tournaments });

    const r = await updateJoinSettingsAction("t1", { requireDecklists: true });

    expect(r).toEqual({ success: true });
    expect(tournaments.update).toHaveBeenCalledWith({ require_decklists: true });
  });

  it("turning decklists OFF never needs a format and skips the lookup", async () => {
    const tournaments = makeNode();
    tournaments._resp = { data: null, error: null };
    userClientImpl = makeClient({ tournaments });

    const r = await updateJoinSettingsAction("t1", { requireDecklists: false });

    expect(r).toEqual({ success: true });
    expect(tournaments.select).not.toHaveBeenCalled();
    expect(tournaments.update).toHaveBeenCalledWith({ require_decklists: false });
  });

  it("never writes deck_format — that's Tournament Settings' column now", async () => {
    const tournaments = makeNode();
    tournaments._resp = { data: { deck_format: "T2" }, error: null };
    userClientImpl = makeClient({ tournaments });

    await updateJoinSettingsAction("t1", { requireDecklists: true });

    for (const call of tournaments.update.mock.calls) {
      expect(call[0]).not.toHaveProperty("deck_format");
    }
  });
});

// ─── setUnofficialFormatAction ──────────────────────────────────────────
//
// The QR Join dialog's one event-type write: an Unofficial event's format,
// computed by planEventTypeChange like a Settings save. Refused for any other
// category, and once lists checked against the stored format are on record.

describe("setUnofficialFormatAction", () => {
  const ROW = {
    name: "Friday Night Redemption",
    tier: null,
    category: "Unofficial",
    city: "Wichita",
    state: "KS",
    deck_format: "Other",
    max_score: 5,
    round_length: 45,
    require_decklists: false,
    created_at: "2026-12-05T18:00:00Z",
  };

  function setup(row: Record<string, unknown> | null, submissions = 0) {
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });
    const tournaments = makeNode();
    tournaments.maybeSingle
      .mockResolvedValueOnce({ data: row ? { id: "t1" } : null, error: null }) // requireHost
      .mockResolvedValueOnce({ data: row, error: null }) // the event row
      .mockImplementationOnce(async () => ({
        // The write answers with what it saved.
        data: { require_decklists: false, ...tournaments.update.mock.calls[0]?.[0] },
        error: null,
      }));
    userClientImpl = makeClient({ tournaments });
    const counts = makeNode();
    counts._resp = { data: null, count: submissions, error: null };
    adminImpl = makeClient({ tournament_deck_submissions: counts });
    return { tournaments, counts };
  }

  it.each(["Sealed", "", "T1"])("refuses %j before reading anything", async (format) => {
    const r = await setUnofficialFormatAction("t1", format);
    expect(r).toEqual({ success: false, error: "invalid_format" });
    expect(createClient).not.toHaveBeenCalled();
  });

  it("not the host: not_found, nothing written, admin client untouched", async () => {
    const { tournaments, counts } = setup(null);
    const r = await setUnofficialFormatAction("t1", "T2");
    expect(r).toEqual({ success: false, error: "not_found" });
    expect(tournaments.update).not.toHaveBeenCalled();
    expect(counts.select).not.toHaveBeenCalled();
  });

  it.each(["Type 2", null])("category %j: not_unofficial, nothing written", async (category) => {
    const { tournaments } = setup({ ...ROW, category, deck_format: "T2" });
    const r = await setUnofficialFormatAction("t1", "Paragon");
    expect(r).toEqual({ success: false, error: "not_unofficial" });
    expect(tournaments.update).not.toHaveBeenCalled();
  });

  it("refuses once lists checked against the stored format are on record", async () => {
    const { tournaments, counts } = setup({ ...ROW, deck_format: "T2" }, 2);
    const r = await setUnofficialFormatAction("t1", "Paragon");
    expect(r).toEqual({ success: false, error: "decklists_submitted" });
    expect(tournaments.update).not.toHaveBeenCalled();
    // Only lists with a deck check result count: a hand-attached list with no verdict has nothing to go stale.
    expect(counts.not).toHaveBeenCalledWith("is_legal", "is", null);
    expect(counts.eq).toHaveBeenCalledWith("tournament_id", "t1");
  });

  it("a real format with only unchecked lists on record can still change (undoing a mis-pick)", async () => {
    const { tournaments } = setup({ ...ROW, deck_format: "T2" }, 0);
    const r = await setUnofficialFormatAction("t1", "Other");
    expect(r.success).toBe(true);
    expect(tournaments.update).toHaveBeenCalledWith({ deck_format: "Other" });
  });

  it("lists on an Other event carry no verdict: the format still changes, and the count is never read", async () => {
    const { tournaments, counts } = setup({ ...ROW, deck_format: "Other" }, 3);
    const r = await setUnofficialFormatAction("t1", "T2");
    expect(r).toEqual({ success: true, deckFormat: "T2", requireDecklists: false });
    expect(tournaments.update).toHaveBeenCalledWith({ deck_format: "T2" });
    expect(counts.select).not.toHaveBeenCalled();
  });

  it("the stored format again: success, nothing written or counted", async () => {
    const { tournaments, counts } = setup({ ...ROW, deck_format: "T2", require_decklists: true });
    const r = await setUnofficialFormatAction("t1", "T2");
    expect(r).toEqual({ success: true, deckFormat: "T2", requireDecklists: true });
    expect(tournaments.update).not.toHaveBeenCalled();
    expect(counts.select).not.toHaveBeenCalled();
  });

  it("Other -> T2 writes the format and nothing else", async () => {
    const { tournaments } = setup(ROW);
    await setUnofficialFormatAction("t1", "T2");
    expect(tournaments.update).toHaveBeenCalledTimes(1);
    expect(tournaments.update).toHaveBeenCalledWith({ deck_format: "T2" });
  });

  it("T2 with decklists required -> Other keeps the requirement: lists are then collected unchecked", async () => {
    const { tournaments } = setup({ ...ROW, deck_format: "T2", require_decklists: true });
    // The write's answer carries the stored requirement, which the patch leaves alone.
    tournaments.maybeSingle.mockReset();
    tournaments.maybeSingle
      .mockResolvedValueOnce({ data: { id: "t1" }, error: null })
      .mockResolvedValueOnce({ data: { ...ROW, deck_format: "T2", require_decklists: true }, error: null })
      .mockResolvedValueOnce({ data: { deck_format: "Other", require_decklists: true }, error: null });
    const r = await setUnofficialFormatAction("t1", "Other");
    expect(tournaments.update).toHaveBeenCalledWith({ deck_format: "Other" });
    expect(r).toEqual({ success: true, deckFormat: "Other", requireDecklists: true });
  });

  it("never writes the name, category, tier or location", async () => {
    const { tournaments } = setup({ ...ROW, tier: "Local (Open)" });
    await setUnofficialFormatAction("t1", "Limited");
    for (const [patch] of tournaments.update.mock.calls) {
      for (const key of ["name", "category", "tier", "city", "state"]) {
        expect(patch).not.toHaveProperty(key);
      }
    }
  });
});

// ─── getJoinStatsAction ─────────────────────────────────────────────────

describe("getJoinStatsAction", () => {
  // An admin client whose every count query is its own chain, answered by whether it filters on a verdict.
  function countsClient(onRecord: number, checked: number) {
    const chains: any[] = [];
    return {
      chains,
      from: vi.fn((table: string) => {
        const chain: any = { table, filters: [] as unknown[][] };
        chain.select = vi.fn(() => chain);
        chain.eq = vi.fn((...args: unknown[]) => (chain.filters.push(["eq", ...args]), chain));
        chain.not = vi.fn((...args: unknown[]) => (chain.filters.push(["not", ...args]), chain));
        chain.then = (resolve: any) =>
          resolve({ count: chain.filters.some((f: unknown[]) => f[0] === "not") ? checked : onRecord, error: null });
        chains.push(chain);
        return chain;
      }),
    };
  }

  it("counts players, lists on record, and lists with a deck check result", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });
    const tournaments = makeNode();
    tournaments._resp = { data: { id: "t1" }, error: null };
    const participants = makeNode();
    participants._resp = { data: null, count: 9, error: null };
    userClientImpl = makeClient({ tournaments, participants });
    const admin = countsClient(5, 2);
    adminImpl = admin;

    const r = await getJoinStatsAction("t1");

    expect(r).toEqual({ success: true, joined: 9, submitted: 5, checked: 2 });
    const checkedQuery = admin.chains.find((c) => c.filters.some((f: unknown[]) => f[0] === "not"));
    expect(checkedQuery.table).toBe("tournament_deck_submissions");
    expect(checkedQuery.filters).toContainEqual(["not", "is_legal", "is", null]);
    expect(checkedQuery.filters).toContainEqual(["eq", "tournament_id", "t1"]);
  });

  it("not the host: zeros, admin client untouched", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "intruder" } } });
    const tournaments = makeNode();
    tournaments._resp = { data: null, error: null };
    userClientImpl = makeClient({ tournaments });
    const admin = countsClient(5, 2);
    adminImpl = admin;

    expect(await getJoinStatsAction("t1")).toEqual({ success: false, joined: 0, submitted: 0, checked: 0 });
    expect(admin.from).not.toHaveBeenCalled();
  });
});

// ─── attachDeckToParticipantAction — no-format path access control ──────
//
// On a tournament with no declared format, host-attach can't route through
// buildDeckSubmission (it requires a FormatId) and instead reads the deck
// via the admin client directly. That read bypasses RLS entirely, so it
// must re-enforce buildDeckSubmission's own access rule by hand: owner OR
// not-private. Otherwise a host could attach ANY deck UUID — not just ones
// surfaced by searchDecksForTournamentAction — and read a stranger's
// private decklist back via the submission snapshot.

describe("attachDeckToParticipantAction — no-format path", () => {
  function setupNoFormatHost(deck: { name: string; user_id: string; visibility: string; paragon?: string }) {
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });

    const tournamentDecklists = makeNode();
    tournamentDecklists._resp = { data: null, error: null }; // no existing row -> insert branch

    const tournaments = makeNode();
    tournaments.maybeSingle
      .mockResolvedValueOnce({ data: { id: "t1" }, error: null }) // requireHost
      .mockResolvedValueOnce({ data: { deck_format: null }, error: null }); // deck_format lookup

    userClientImpl = makeClient({ tournament_decklists: tournamentDecklists, tournaments });

    const participants = makeNode();
    participants._resp = { data: { id: "p1" }, error: null }; // participant belongs to t1

    const decks = makeNode();
    decks.maybeSingle.mockResolvedValue({ data: deck, error: null });
    const deckCards = makeNode();
    const submissions = makeNode();
    adminImpl = makeClient({
      participants,
      decks,
      deck_cards: deckCards,
      tournament_deck_submissions: submissions,
    });

    return { decks, deckCards, submissions, tournamentDecklists };
  }

  it("private deck owned by someone else -> refused, nothing written", async () => {
    const { deckCards, submissions, tournamentDecklists } = setupNoFormatHost({
      name: "Victim's Private Deck",
      user_id: "victim1",
      visibility: "private",
    });

    const r = await attachDeckToParticipantAction("t1", "p1", "victim-deck-1");

    // The attach row is refused too: a standing attach would be copied from the
    // live deck when the event's decklists are published.
    expect(r).toEqual({ success: false, error: "deck_not_accessible" });
    expect(tournamentDecklists.insert).not.toHaveBeenCalled();
    expect(tournamentDecklists.update).not.toHaveBeenCalled();
    expect(deckCards.select).not.toHaveBeenCalled();
    expect(submissions.upsert).not.toHaveBeenCalled();
  });

  it("the host's OWN private deck is still snapshotted", async () => {
    const { deckCards, submissions } = setupNoFormatHost({
      name: "My Own Private Deck",
      user_id: "host1",
      visibility: "private",
    });
    deckCards._resp = { data: [], error: null };

    const r = await attachDeckToParticipantAction("t1", "p1", "own-deck-1");

    expect(r).toEqual({ success: true });
    expect(deckCards.select).toHaveBeenCalledTimes(1);
    expect(submissions.upsert).toHaveBeenCalledTimes(1);
  });

  it("keeps the deck's Paragon, for a format chosen later", async () => {
    const { deckCards, submissions } = setupNoFormatHost({
      name: "Moses Deck",
      user_id: "host1",
      visibility: "private",
      paragon: "Moses",
    });
    deckCards._resp = { data: [], error: null };

    await attachDeckToParticipantAction("t1", "p1", "own-deck-1");

    expect(submissions.upsert.mock.calls[0][0].deck_snapshot.paragon).toBe("Moses");
  });

  it("a public deck owned by someone else is still snapshotted", async () => {
    const { deckCards, submissions } = setupNoFormatHost({
      name: "Public Deck",
      user_id: "someoneElse",
      visibility: "public",
    });
    deckCards._resp = { data: [], error: null };

    const r = await attachDeckToParticipantAction("t1", "p1", "public-deck-1");

    expect(r).toEqual({ success: true });
    expect(deckCards.select).toHaveBeenCalledTimes(1);
    expect(submissions.upsert).toHaveBeenCalledTimes(1);
  });
});

// ─── attachDeckToParticipantAction — deck access, before any write ──────
//
// The attach row itself must obey the deck access rule (the host owns the
// deck, or it is not private). Publishing copies a deck that has no
// submission straight from the live deck, so a standing attach of someone
// else's private deck would end up as a public copy.

describe("attachDeckToParticipantAction — deck access", () => {
  function setupHost(deck: { user_id: string; visibility: string } | null) {
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });
    mockBuildDeckSubmission.mockResolvedValue({
      success: true,
      snapshot: { deckName: "D", deckFormat: "Limited", cards: [] },
      isLegal: true,
      issues: [],
      hasUnresolvedCards: false,
    });

    const tournaments = makeNode();
    tournaments.maybeSingle
      .mockResolvedValueOnce({ data: { id: "t1" }, error: null }) // requireHost
      .mockResolvedValueOnce({ data: { deck_format: "Limited", decklists_published: false }, error: null });
    const tournamentDecklists = makeNode();
    tournamentDecklists._resp = { data: null, error: null }; // no existing row -> insert branch
    userClientImpl = makeClient({ tournaments, tournament_decklists: tournamentDecklists });

    const participants = makeNode();
    participants._resp = { data: { id: "p1" }, error: null };
    const decks = makeNode();
    decks.maybeSingle.mockResolvedValue({ data: deck, error: null });
    const submissions = makeNode();
    adminImpl = makeClient({ participants, decks, tournament_deck_submissions: submissions });

    return { tournamentDecklists, submissions };
  }

  it("someone else's private deck is refused, and nothing is written", async () => {
    const { tournamentDecklists, submissions } = setupHost({ user_id: "victim1", visibility: "private" });

    const r = await attachDeckToParticipantAction("t1", "p1", "victim-deck-1");

    expect(r).toEqual({ success: false, error: "deck_not_accessible" });
    expect(tournamentDecklists.select).not.toHaveBeenCalled();
    expect(tournamentDecklists.insert).not.toHaveBeenCalled();
    expect(tournamentDecklists.update).not.toHaveBeenCalled();
    expect(mockBuildDeckSubmission).not.toHaveBeenCalled();
    expect(submissions.upsert).not.toHaveBeenCalled();
  });

  it("a deck that does not exist is refused, and nothing is written", async () => {
    const { tournamentDecklists, submissions } = setupHost(null);

    const r = await attachDeckToParticipantAction("t1", "p1", "no-such-deck");

    expect(r).toEqual({ success: false, error: "deck_not_found" });
    expect(tournamentDecklists.insert).not.toHaveBeenCalled();
    expect(tournamentDecklists.update).not.toHaveBeenCalled();
    expect(submissions.upsert).not.toHaveBeenCalled();
  });

  it("the host's own private deck is attached", async () => {
    const { tournamentDecklists, submissions } = setupHost({ user_id: "host1", visibility: "private" });

    const r = await attachDeckToParticipantAction("t1", "p1", "own-deck-1");

    expect(r).toEqual({ success: true });
    expect(tournamentDecklists.insert).toHaveBeenCalledWith({
      tournament_id: "t1",
      participant_id: "p1",
      deck_id: "own-deck-1",
    });
    expect(submissions.upsert).toHaveBeenCalledTimes(1);
  });

  it("someone else's unlisted deck is attached", async () => {
    const { tournamentDecklists, submissions } = setupHost({ user_id: "someoneElse", visibility: "unlisted" });

    const r = await attachDeckToParticipantAction("t1", "p1", "unlisted-deck-1");

    expect(r).toEqual({ success: true });
    expect(tournamentDecklists.insert).toHaveBeenCalledTimes(1);
    expect(submissions.upsert).toHaveBeenCalledTimes(1);
  });
});

// ─── attachDeckToParticipantAction — participant/tournament scoping ─────
//
// requireHost only proves the caller hosts SOME tournament (their own). The
// admin upsert into tournament_deck_submissions is keyed onConflict:
// "participant_id" and bypasses RLS entirely, so a hostile host of their
// own tournament could otherwise pass a victim's participantId (from a
// DIFFERENT tournament) and repoint/overwrite the victim's submission row.
// Guard: admin-read the participant scoped to (id, tournament_id) and bail
// before any write when it doesn't match — same pattern
// removeParticipantWithBlockAction already uses.

describe("attachDeckToParticipantAction — participant/tournament scoping", () => {
  it("participantId belongs to a different tournament -> failure, no tournament_decklists or submissions writes", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });

    const tournaments = makeNode();
    tournaments._resp = { data: { id: "t1" }, error: null }; // requireHost: caller hosts t1

    const tournamentDecklists = makeNode();
    userClientImpl = makeClient({ tournaments, tournament_decklists: tournamentDecklists });

    const participants = makeNode();
    // Admin-scoped lookup for (id: "p1", tournament_id: "t1") finds nothing —
    // p1 actually belongs to a different (victim's) tournament.
    participants._resp = { data: null, error: null };
    const submissions = makeNode();
    adminImpl = makeClient({ participants, tournament_deck_submissions: submissions });

    const r = await attachDeckToParticipantAction("t1", "p1", "some-deck");

    expect(r).toEqual({ success: false, error: "not_found" });
    expect(participants.eq).toHaveBeenCalledWith("id", "p1");
    expect(participants.eq).toHaveBeenCalledWith("tournament_id", "t1");
    expect(tournamentDecklists.select).not.toHaveBeenCalled();
    expect(tournamentDecklists.insert).not.toHaveBeenCalled();
    expect(tournamentDecklists.update).not.toHaveBeenCalled();
    expect(submissions.upsert).not.toHaveBeenCalled();
  });

  it("non-host -> failure before any participant lookup", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "intruder" } } });
    const tournaments = makeNode();
    tournaments._resp = { data: null, error: null }; // RLS: not visible to non-host
    userClientImpl = makeClient({ tournaments });
    const adminFrom = vi.fn();
    adminImpl = { from: adminFrom };

    const r = await attachDeckToParticipantAction("t1", "p1", "some-deck");

    expect(r).toEqual({ success: false, error: "not_found" });
    expect(adminFrom).not.toHaveBeenCalled();
  });
});

// ─── detachDeckFromParticipantAction ────────────────────────────────────

describe("detachDeckFromParticipantAction", () => {
  it("zero-row user-client delete (not the host) touches NO submission row", async () => {
    const tournamentDecklists = makeNode();
    tournamentDecklists._resp = { data: [], error: null }; // RLS blocked the delete
    userClientImpl = makeClient({ tournament_decklists: tournamentDecklists });
    const adminFrom = vi.fn();
    adminImpl = { from: adminFrom };

    const r = await detachDeckFromParticipantAction("p1");

    expect(r).toEqual({ success: false, error: "not_found" });
    expect(adminFrom).not.toHaveBeenCalled();
  });

  it("a real deleted row admin-deletes the submission", async () => {
    const tournamentDecklists = makeNode();
    tournamentDecklists._resp = { data: [{ tournament_id: "t1" }], error: null };
    userClientImpl = makeClient({ tournament_decklists: tournamentDecklists });
    const submissions = makeNode();
    adminImpl = makeClient({ tournament_deck_submissions: submissions });

    const r = await detachDeckFromParticipantAction("p1");

    expect(r).toEqual({ success: true });
    expect(submissions.delete).toHaveBeenCalledTimes(1);
    expect(submissions.eq).toHaveBeenCalledWith("participant_id", "p1");
  });

  // A published event has a public copy of the deck. Once the link row is gone
  // nothing points at that copy, so it has to come down first.
  function publishedDeck(hostReadsTournament: boolean) {
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });
    const tournaments = makeNode();
    tournaments._resp = { data: hostReadsTournament ? { id: "t1" } : null, error: null };
    const tournamentDecklists = makeNode();
    tournamentDecklists.maybeSingle.mockResolvedValue({
      data: { tournament_id: "t1", published_deck_id: "pub-1" },
      error: null,
    });
    tournamentDecklists._resp = { data: [{ tournament_id: "t1" }], error: null };
    userClientImpl = makeClient({ tournaments, tournament_decklists: tournamentDecklists });
    const decks = makeNode();
    const submissions = makeNode();
    adminImpl = makeClient({ decks, tournament_deck_submissions: submissions });
    return { tournamentDecklists, decks, submissions };
  }

  it("published deck: the public copy is deleted, before the link row", async () => {
    const { tournamentDecklists, decks, submissions } = publishedDeck(true);

    const r = await detachDeckFromParticipantAction("p1");

    expect(r).toEqual({ success: true });
    expect(decks.delete).toHaveBeenCalledTimes(1);
    expect(decks.in).toHaveBeenCalledWith("id", ["pub-1"]);
    // System-owned copies only: never a player's own deck.
    expect(decks.eq).toHaveBeenCalledWith("user_id", REDEMPTIONCCG_USER_ID);
    expect(tournamentDecklists.delete).toHaveBeenCalledTimes(1);
    expect(decks.delete.mock.invocationCallOrder[0]).toBeLessThan(
      tournamentDecklists.delete.mock.invocationCallOrder[0]
    );
    expect(submissions.delete).toHaveBeenCalledTimes(1);
  });

  it("published deck: when the public copy cannot be deleted, nothing else is removed", async () => {
    const { tournamentDecklists, decks, submissions } = publishedDeck(true);
    decks._resp = { data: null, error: { message: "boom" } };

    const r = await detachDeckFromParticipantAction("p1");

    expect(r).toEqual({ success: false, error: "public_copy_not_removed" });
    expect(tournamentDecklists.delete).not.toHaveBeenCalled();
    expect(submissions.delete).not.toHaveBeenCalled();
  });

  it("published deck: someone who can read the row but is not the host deletes nothing", async () => {
    // Published link rows are publicly readable, so reading one proves nothing.
    const { tournamentDecklists, decks, submissions } = publishedDeck(false);

    const r = await detachDeckFromParticipantAction("p1");

    expect(r).toEqual({ success: false, error: "not_found" });
    expect(decks.delete).not.toHaveBeenCalled();
    expect(tournamentDecklists.delete).not.toHaveBeenCalled();
    expect(submissions.delete).not.toHaveBeenCalled();
  });
});

// ─── deleteTournamentAction ─────────────────────────────────────────────

describe("deleteTournamentAction", () => {
  function setup(opts: { isHost?: boolean; copies?: (string | null)[] } = {}) {
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });
    const tournaments = makeNode();
    tournaments.maybeSingle.mockResolvedValue({
      data: opts.isHost === false ? null : { id: "t1" },
      error: null,
    });
    const tournamentDecklists = makeNode();
    tournamentDecklists._resp = {
      data: (opts.copies ?? []).map((id) => ({ published_deck_id: id })),
      error: null,
    };
    userClientImpl = makeClient({ tournaments, tournament_decklists: tournamentDecklists });
    const decks = makeNode();
    adminImpl = makeClient({ decks });
    return { tournaments, tournamentDecklists, decks };
  }

  it("published tournament: its public deck copies are deleted, then the tournament", async () => {
    const { tournaments, decks } = setup({ copies: ["pub-1", "pub-2"] });

    const r = await deleteTournamentAction("t1");

    expect(r).toEqual({ success: true });
    expect(decks.delete).toHaveBeenCalledTimes(1);
    expect(decks.in).toHaveBeenCalledWith("id", ["pub-1", "pub-2"]);
    expect(decks.eq).toHaveBeenCalledWith("user_id", REDEMPTIONCCG_USER_ID);
    expect(tournaments.delete).toHaveBeenCalledTimes(1);
    expect(tournaments.eq).toHaveBeenCalledWith("id", "t1");
    expect(decks.delete.mock.invocationCallOrder[0]).toBeLessThan(
      tournaments.delete.mock.invocationCallOrder[0]
    );
  });

  it("nothing published: deletes the tournament and no deck", async () => {
    const { tournaments, decks } = setup({ copies: [] });

    const r = await deleteTournamentAction("t1");

    expect(r).toEqual({ success: true });
    expect(decks.delete).not.toHaveBeenCalled();
    expect(tournaments.delete).toHaveBeenCalledTimes(1);
  });

  it("when the public copies cannot be deleted, the tournament is kept", async () => {
    const { tournaments, decks } = setup({ copies: ["pub-1"] });
    decks._resp = { data: null, error: { message: "boom" } };

    const r = await deleteTournamentAction("t1");

    expect(r).toEqual({ success: false, error: "public_copies_not_removed" });
    expect(tournaments.delete).not.toHaveBeenCalled();
  });

  it("when the copies cannot be looked up, the tournament is kept", async () => {
    const { tournaments, tournamentDecklists, decks } = setup();
    tournamentDecklists._resp = { data: null, error: { message: "boom" } };

    const r = await deleteTournamentAction("t1");

    expect(r).toEqual({ success: false, error: "boom" });
    expect(decks.delete).not.toHaveBeenCalled();
    expect(tournaments.delete).not.toHaveBeenCalled();
  });

  it("not the host: nothing is deleted", async () => {
    const { tournaments, decks } = setup({ isHost: false, copies: ["pub-1"] });

    const r = await deleteTournamentAction("t1");

    expect(r).toEqual({ success: false, error: "not_found" });
    expect(decks.delete).not.toHaveBeenCalled();
    expect(tournaments.delete).not.toHaveBeenCalled();
  });
});

// ─── removeParticipantWithBlockAction ───────────────────────────────────

describe("removeParticipantWithBlockAction", () => {
  function setupHost(participantUserId: string | null) {
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });
    const tournaments = makeNode();
    tournaments._resp = { data: { id: "t1" }, error: null };
    const participantsUser = makeNode();
    participantsUser._resp = { data: null, error: null };
    userClientImpl = makeClient({ tournaments, participants: participantsUser });

    const participantsAdmin = makeNode();
    participantsAdmin._resp = { data: { user_id: participantUserId }, error: null };
    const joinBlocks = makeNode();
    adminImpl = makeClient({ participants: participantsAdmin, tournament_join_blocks: joinBlocks });
    return { joinBlocks };
  }

  it("block=true + user-linked participant -> inserts the block", async () => {
    const { joinBlocks } = setupHost("u1");

    const r = await removeParticipantWithBlockAction("t1", "p1", true);

    expect(r).toEqual({ success: true });
    expect(joinBlocks.upsert).toHaveBeenCalledWith(
      { tournament_id: "t1", user_id: "u1" },
      expect.objectContaining({ ignoreDuplicates: true })
    );
  });

  it("block=false -> no block row inserted even though the participant is user-linked", async () => {
    const { joinBlocks } = setupHost("u1");

    const r = await removeParticipantWithBlockAction("t1", "p1", false);

    expect(r).toEqual({ success: true });
    expect(joinBlocks.upsert).not.toHaveBeenCalled();
  });

  it("block=true but participant was never account-linked -> no block row inserted", async () => {
    const { joinBlocks } = setupHost(null);

    const r = await removeParticipantWithBlockAction("t1", "p1", true);

    expect(r).toEqual({ success: true });
    expect(joinBlocks.upsert).not.toHaveBeenCalled();
  });

  it("non-host -> failure, admin client never touched", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "intruder" } } });
    const tournaments = makeNode();
    tournaments._resp = { data: null, error: null }; // RLS: not visible to non-host
    userClientImpl = makeClient({ tournaments });
    const adminFrom = vi.fn();
    adminImpl = { from: adminFrom };

    const r = await removeParticipantWithBlockAction("t1", "p1", true);

    expect(r).toEqual({ success: false, error: "not_found" });
    expect(adminFrom).not.toHaveBeenCalled();
  });
});

// ─── recheckAllSubmissionsAction ────────────────────────────────────────

describe("recheckAllSubmissionsAction", () => {
  it("updates is_legal/deckcheck_issues from each submission's snapshot and counts newly-illegal", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });
    const tournaments = makeNode();
    tournaments._resp = { data: { id: "t1", deck_format: "Limited" }, error: null };
    userClientImpl = makeClient({ tournaments });

    const submissions = makeNode();
    submissions._resp = {
      data: [
        {
          id: "s1",
          is_legal: true,
          deck_snapshot: {
            deckName: "D1",
            deckFormat: "Limited",
            cards: [
              { name: "Card A", set: "TPC", imgFile: null, quantity: 40, zone: "main" },
              { name: "Card B", set: "TPC", imgFile: null, quantity: 10, zone: "reserve" },
            ],
          },
        },
        {
          id: "s2",
          is_legal: false,
          deck_snapshot: {
            deckName: "D2",
            deckFormat: "Limited",
            paragon: "Moses",
            cards: [{ name: "Card C", set: "TPC", imgFile: null, quantity: 50, zone: "main" }],
          },
        },
      ],
      error: null,
    };
    adminImpl = makeClient({ tournament_deck_submissions: submissions });

    mockCheckDeck
      .mockResolvedValueOnce({ valid: false, issues: [{ type: "error", rule: "x", message: "now illegal" }] })
      .mockResolvedValueOnce({ valid: true, issues: [] });

    const r = await recheckAllSubmissionsAction("t1");

    expect(r).toEqual({ success: true, rechecked: 2, nowIllegal: 1 });
    expect(mockCheckDeck).toHaveBeenNthCalledWith(
      1,
      [{ name: "Card A", set: "TPC", quantity: 40, imgFile: undefined }],
      [{ name: "Card B", set: "TPC", quantity: 10, imgFile: undefined }],
      "Limited",
      undefined
    );
    // A list that carries its Paragon is re-checked against it.
    expect(mockCheckDeck.mock.calls[1][3]).toBe("Moses");
    expect(submissions.update).toHaveBeenNthCalledWith(1, {
      is_legal: false,
      deckcheck_issues: [{ type: "error", rule: "x", message: "now illegal" }],
    });
    expect(submissions.update).toHaveBeenNthCalledWith(2, { is_legal: true, deckcheck_issues: null });
  });

  it("format null/'Other' -> fails fast, never calls checkDeck", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });
    const tournaments = makeNode();
    tournaments._resp = { data: { id: "t1", deck_format: null }, error: null };
    userClientImpl = makeClient({ tournaments });
    const submissions = makeNode();
    adminImpl = makeClient({ tournament_deck_submissions: submissions });

    const r = await recheckAllSubmissionsAction("t1");

    expect(r).toEqual({ success: false, rechecked: 0, nowIllegal: 0, error: "format_required" });
    expect(mockCheckDeck).not.toHaveBeenCalled();
    expect(submissions.select).not.toHaveBeenCalled();
  });
});

// ─── setResultsPublishedAction / persistFinalPlaces ─────────────────────

describe("updateSubmissionAsHostAction", () => {
  const CARDS = [{ name: "Card A", set: "TPC", imgFile: "a", quantity: 50, zone: "main" }];
  const asHost = (deckFormat: string | null) => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });
    const tournaments = makeNode();
    tournaments._resp = { data: { id: "t1", deck_format: deckFormat }, error: null };
    userClientImpl = makeClient({ tournaments });
    const submissions = makeNode();
    submissions._resp = { data: { id: "s1", deck_snapshot: { deckName: "D1", deckFormat: "Type 1", cards: [] } }, error: null };
    adminImpl = makeClient({ tournament_deck_submissions: submissions });
    return submissions;
  };

  beforeEach(() => {
    mockCleanSnapshotCards.mockImplementation((c: any) => c);
    mockCheckSnapshotCards.mockResolvedValue({ isLegal: true, issues: [], hasUnresolvedCards: false });
  });

  it("saves the corrected list under the host's name, with the check's verdict", async () => {
    const submissions = asHost("Limited");
    const issues = [{ type: "error", rule: "x", message: "too few" }];
    mockCheckSnapshotCards.mockResolvedValue({ isLegal: false, issues, hasUnresolvedCards: false });

    const r = await updateSubmissionAsHostAction("t1", "p1", CARDS);

    // Saved even though it fails the check: the host's list is recorded, not gated.
    expect(r).toEqual({ success: true, isLegal: false, issues });
    expect(mockCheckSnapshotCards).toHaveBeenCalledWith(CARDS, "Limited", undefined);
    expect(submissions.eq).toHaveBeenCalledWith("tournament_id", "t1");
    expect(submissions.eq).toHaveBeenCalledWith("participant_id", "p1");
    expect(submissions.update).toHaveBeenCalledWith(
      expect.objectContaining({
        deck_snapshot: { deckName: "D1", deckFormat: "Type 1", cards: CARDS },
        is_legal: false,
        deckcheck_issues: issues,
        submitted_by: "host1",
        source: "host",
      })
    );
  });

  it("no declared format: saved without a verdict, and the check never runs", async () => {
    const submissions = asHost(null);
    const r = await updateSubmissionAsHostAction("t1", "p1", CARDS);
    expect(r).toEqual({ success: true, isLegal: null, issues: [] });
    expect(mockCheckSnapshotCards).not.toHaveBeenCalled();
    expect(submissions.update).toHaveBeenCalledWith(expect.objectContaining({ is_legal: null, deckcheck_issues: null }));
  });

  it("non-host -> failure, admin client never touched", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "someone" } } });
    const tournaments = makeNode(); // RLS hides the row from a non-host
    userClientImpl = makeClient({ tournaments });
    adminImpl = null;
    expect(await updateSubmissionAsHostAction("t1", "p1", CARDS)).toEqual({ success: false, error: "not_found" });
  });

  it("a participant with no submission in this tournament -> failure, nothing written", async () => {
    const submissions = asHost("Limited");
    submissions._resp = { data: null, error: null };
    expect(await updateSubmissionAsHostAction("t1", "other-events-participant", CARDS)).toEqual({ success: false, error: "not_found" });
    expect(submissions.update).not.toHaveBeenCalled();
  });

  it("input that is not a card list -> failure, nothing read or written", async () => {
    const submissions = asHost("Limited");
    mockCleanSnapshotCards.mockReturnValue(null);
    expect(await updateSubmissionAsHostAction("t1", "p1", { not: "cards" })).toEqual({ success: false, error: "invalid_cards" });
    expect(submissions.update).not.toHaveBeenCalled();
  });
});

describe("setResultsPublishedAction", () => {
  it("published=true persists final places (via the shared persistFinalPlaces helper)", async () => {
    const participants = makeNode();
    participants._resp = { data: null, error: null };
    const tournaments = makeNode();
    tournaments._resp = { data: null, error: null };
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });
    tournaments.maybeSingle.mockResolvedValueOnce({ data: { id: "t1" }, error: null }); // requireHost
    userClientImpl = makeClient({ participants, tournaments });

    mockBuildStateFromSupabase.mockResolvedValue({ fake: "state" });
    mockComputeFinalStandings.mockReturnValue([
      { participantId: "p1", place: 1 },
      { participantId: "p2", place: 2 },
    ]);

    const r = await setResultsPublishedAction("t1", true);

    expect(r).toEqual({ success: true });
    expect(mockBuildStateFromSupabase).toHaveBeenCalledWith(userClientImpl, "t1");
    expect(mockComputeFinalStandings).toHaveBeenCalledWith({ fake: "state" });
    // place writes for both placed participants, plus the dropped-out clear.
    expect(participants.update).toHaveBeenCalledWith({ place: 1 });
    expect(participants.update).toHaveBeenCalledWith({ place: 2 });
    expect(participants.update).toHaveBeenCalledWith({ place: null });
    expect(tournaments.update).toHaveBeenCalledWith({ results_published: true });
  });

  it("published=false does NOT recompute standings, only flips the flag", async () => {
    const tournaments = makeNode();
    tournaments._resp = { data: null, error: null };
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });
    tournaments.maybeSingle.mockResolvedValueOnce({ data: { id: "t1" }, error: null }); // requireHost
    userClientImpl = makeClient({ tournaments });

    const r = await setResultsPublishedAction("t1", false);

    expect(r).toEqual({ success: true });
    expect(mockBuildStateFromSupabase).not.toHaveBeenCalled();
    expect(tournaments.update).toHaveBeenCalledWith({ results_published: false });
  });
});

// ─── publishTournamentDecklistsAction ───────────────────────────────────

describe("publishTournamentDecklistsAction — snapshot-first", () => {
  it("prefers the submission snapshot over the live deck when both exist", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });

    const tournaments = makeNode();
    tournaments.single.mockResolvedValue({ data: { name: "Spring Open" }, error: null });
    tournaments.maybeSingle.mockResolvedValue({ data: { id: "t1" }, error: null }); // requireHost
    tournaments._resp = { data: null, error: null }; // final decklists_published update

    const tournamentDecklists = makeNode();
    tournamentDecklists._resp = {
      data: [
        {
          id: "dl1",
          deck_id: "live-deck-1",
          published_deck_id: null,
          participant_id: "p1",
          participants: { name: "Timmy" },
        },
      ],
      error: null,
    };

    const participants = makeNode();
    participants._resp = { data: null, error: null };

    userClientImpl = makeClient({
      tournaments,
      tournament_decklists: tournamentDecklists,
      participants,
    });

    mockBuildStateFromSupabase.mockResolvedValue({ fake: "state" });
    mockComputeFinalStandings.mockReturnValue([{ participantId: "p1", place: 1 }]);

    const submissions = makeNode();
    submissions._resp = {
      data: [
        {
          participant_id: "p1",
          is_legal: true,
          deckcheck_issues: null,
          deck_snapshot: {
            deckName: "Timmy's Submitted Deck",
            deckFormat: "Limited",
            paragon: "Moses",
            cards: [
              { name: "Snapshot Card", set: "TPC", imgFile: "snap.jpg", quantity: 3, zone: "main" },
              // Reserve cards must not reach card_count — without one here the
              // main-only reduce and an all-zone reduce give the same answer.
              { name: "Reserve Card", set: "TPC", imgFile: "res.jpg", quantity: 7, zone: "reserve" },
            ],
          },
        },
      ],
      error: null,
    };

    const decks = makeNode();
    decks.single.mockResolvedValue({ data: { id: "new-deck-1" }, error: null });

    const deckCards = makeNode();
    deckCards._resp = { data: null, error: null };

    adminImpl = makeClient({
      tournament_deck_submissions: submissions,
      decks,
      deck_cards: deckCards,
      tournament_decklists: tournamentDecklists,
    });

    const r = await publishTournamentDecklistsAction("t1", "Limited");

    expect(r).toEqual({ success: true, published: 1, failed: 0 });

    // The live deck may be consulted for ONE thing — the cover art the player
    // hand-picked, which lives on the deck row and not in the snapshot. Cards
    // and metadata must still come from the snapshot, so the "name,
    // description, format..." live-deck fetch must never fire.
    // (Plus the owner and visibility that decide whether the cover may be used.)
    expect(decks.select).toHaveBeenCalledWith("preview_card_1, preview_card_2, user_id, visibility");
    expect(decks.select).toHaveBeenCalledWith("id");
    expect(decks.select).not.toHaveBeenCalledWith(
      expect.stringContaining("description")
    );

    expect(decks.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: REDEMPTIONCCG_USER_ID,
        name: "Timmy - 1st Place - Spring Open",
        // Without it the copy of a legal Paragon deck fails the deck check.
        paragon: "Moses",
        // Main only — the 7 reserve cards in the snapshot don't count.
        card_count: 3,
        is_legal: true,
        deckcheck_issues: null,
        visibility: "public",
      })
    );

    // The bug this replaced: published copies from a snapshot got null covers
    // and rendered as blank tiles on the community decks page. Assert the
    // wiring, not just the helper — reverting the call site must fail here.
    const published = decks.insert.mock.calls[0][0];
    expect(published.preview_card_1).toBe("snap.jpg");
    expect(published.preview_card_1).not.toBeNull();

    expect(deckCards.insert).toHaveBeenCalledWith([
      {
        deck_id: "new-deck-1",
        card_name: "Snapshot Card",
        card_set: "TPC",
        card_img_file: "snap.jpg",
        quantity: 3,
        zone: "main",
      },
      {
        deck_id: "new-deck-1",
        card_name: "Reserve Card",
        card_set: "TPC",
        card_img_file: "res.jpg",
        quantity: 7,
        zone: "reserve",
      },
    ]);

    expect(tournamentDecklists.update).toHaveBeenCalledWith({ published_deck_id: "new-deck-1" });
  });

  it("drops a hand-picked cover the submitted list doesn't hold", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });

    const tournaments = makeNode();
    tournaments.single.mockResolvedValue({ data: { name: "Spring Open" }, error: null });
    tournaments.maybeSingle.mockResolvedValue({ data: { id: "t1" }, error: null });

    const tournamentDecklists = makeNode();
    tournamentDecklists._resp = {
      data: [{ id: "dl1", deck_id: "live-deck-1", published_deck_id: null, participant_id: "p1", participants: { name: "Timmy" } }],
      error: null,
    };
    userClientImpl = makeClient({ tournaments, tournament_decklists: tournamentDecklists, participants: makeNode() });

    mockBuildStateFromSupabase.mockResolvedValue({ fake: "state" });
    mockComputeFinalStandings.mockReturnValue([{ participantId: "p1", place: 1 }]);

    const submissions = makeNode();
    submissions._resp = {
      data: [
        {
          participant_id: "p1",
          is_legal: true,
          deckcheck_issues: null,
          deck_snapshot: {
            deckName: "Timmy's Submitted Deck",
            deckFormat: "Limited",
            cards: [
              { name: "Snapshot Card", set: "TPC", imgFile: "snap.jpg", quantity: 1, zone: "main" },
              { name: "Snapshot Card Two", set: "TPC", imgFile: "snap2.jpg", quantity: 1, zone: "main" },
            ],
          },
        },
      ],
      error: null,
    };

    // The live deck's covers: one card added after the deck was submitted, one the list still has.
    const decks = makeNode();
    decks.maybeSingle.mockResolvedValue({
      data: { preview_card_1: "added-later.jpg", preview_card_2: "snap2.jpg" },
      error: null,
    });
    decks.single.mockResolvedValue({ data: { id: "new-deck-1" }, error: null });

    adminImpl = makeClient({
      tournament_deck_submissions: submissions,
      decks,
      deck_cards: makeNode(),
      tournament_decklists: tournamentDecklists,
    });

    const r = await publishTournamentDecklistsAction("t1", "Limited");

    expect(r).toEqual({ success: true, published: 1, failed: 0 });
    const published = decks.insert.mock.calls[0][0];
    expect(published.preview_card_1).toBe("snap.jpg");
    expect(published.preview_card_2).toBe("snap2.jpg");
  });

  it("no submission and no live deck (deck_id null) skips the participant without erroring", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });

    const tournaments = makeNode();
    tournaments.single.mockResolvedValue({ data: { name: "Spring Open" }, error: null });
    tournaments.maybeSingle.mockResolvedValue({ data: { id: "t1" }, error: null });
    tournaments._resp = { data: null, error: null };

    const tournamentDecklists = makeNode();
    tournamentDecklists._resp = {
      data: [
        {
          id: "dl1",
          deck_id: null,
          published_deck_id: null,
          participant_id: "p1",
          participants: { name: "Ghost" },
        },
      ],
      error: null,
    };

    const participants = makeNode();
    participants._resp = { data: null, error: null };

    userClientImpl = makeClient({ tournaments, tournament_decklists: tournamentDecklists, participants });

    mockBuildStateFromSupabase.mockResolvedValue(null); // no state -> placementMap stays empty, that's fine

    const submissions = makeNode();
    submissions._resp = { data: [], error: null };
    const decks = makeNode();

    adminImpl = makeClient({
      tournament_deck_submissions: submissions,
      decks,
      tournament_decklists: tournamentDecklists,
    });

    const r = await publishTournamentDecklistsAction("t1", "Limited");

    // Not an error, but not reported as published either.
    expect(r).toEqual({ success: true, published: 0, failed: 1 });
    expect(decks.insert).not.toHaveBeenCalled();
  });
});

// A deck with no submission is copied from the live deck, read with the admin
// client. That read bypasses RLS, so a private deck the host does not own must
// never be copied (it would become a public copy of someone's private list).
describe("publishTournamentDecklistsAction — live deck fallback", () => {
  function setup(liveDeck: { user_id: string; visibility: string }) {
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });

    const tournaments = makeNode();
    tournaments.single.mockResolvedValue({ data: { name: "Spring Open" }, error: null });
    tournaments.maybeSingle.mockResolvedValue({ data: { id: "t1" }, error: null }); // requireHost
    tournaments._resp = { data: null, error: null };

    const tournamentDecklists = makeNode();
    tournamentDecklists._resp = {
      data: [{ id: "dl1", deck_id: "live-1", published_deck_id: null, participant_id: "p1", participants: { name: "Timmy" } }],
      error: null,
    };
    userClientImpl = makeClient({ tournaments, tournament_decklists: tournamentDecklists, participants: makeNode() });
    mockBuildStateFromSupabase.mockResolvedValue(null);

    const submissions = makeNode();
    submissions._resp = { data: [], error: null }; // no submission: the live deck is the source
    const decks = makeNode();
    decks.single
      .mockResolvedValueOnce({
        data: {
          name: "Live",
          description: null,
          format: "Limited",
          paragon: null,
          preview_card_1: null,
          preview_card_2: null,
          card_count: 1,
          is_legal: null,
          deckcheck_issues: null,
          ...liveDeck,
        },
        error: null,
      })
      .mockResolvedValueOnce({ data: { id: "new-1" }, error: null });
    const deckCards = makeNode();
    deckCards._resp = {
      data: [{ card_name: "Live Card", card_set: "TPC", card_img_file: "live.jpg", quantity: 1, zone: "main" }],
      error: null,
    };
    adminImpl = makeClient({
      tournament_deck_submissions: submissions,
      decks,
      deck_cards: deckCards,
      tournament_decklists: tournamentDecklists,
    });
    return { decks, deckCards };
  }

  it("someone else's private deck is not copied, and counts as failed", async () => {
    const { decks, deckCards } = setup({ user_id: "victim1", visibility: "private" });

    const r = await publishTournamentDecklistsAction("t1", "Limited");

    expect(r).toEqual({ success: true, published: 0, failed: 1 });
    expect(deckCards.select).not.toHaveBeenCalled();
    expect(decks.insert).not.toHaveBeenCalled();
  });

  it("the host's own private deck is copied", async () => {
    const { decks } = setup({ user_id: "host1", visibility: "private" });

    const r = await publishTournamentDecklistsAction("t1", "Limited");

    expect(r).toEqual({ success: true, published: 1, failed: 0 });
    expect(decks.insert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: REDEMPTIONCCG_USER_ID, visibility: "public" })
    );
  });

  it("someone else's unlisted deck is copied", async () => {
    const { decks } = setup({ user_id: "someoneElse", visibility: "unlisted" });

    const r = await publishTournamentDecklistsAction("t1", "Limited");

    expect(r).toEqual({ success: true, published: 1, failed: 0 });
    expect(decks.insert).toHaveBeenCalledTimes(1);
  });
});

// A published copy from a snapshot takes the cover the player hand-picked on
// the linked deck, kept only when the submitted list holds that card. The link
// row's deck_id is the host's to write, so without a check the kept-or-dropped
// cover would tell a host which cards someone else's private deck shows.
describe("publishTournamentDecklistsAction — cover from the linked deck", () => {
  function setup(linkedDeck: { user_id: string; visibility: string }, submittedFrom: string, cover = "snap2.jpg") {
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });

    const tournaments = makeNode();
    tournaments.single.mockResolvedValue({ data: { name: "Spring Open" }, error: null });
    tournaments.maybeSingle.mockResolvedValue({ data: { id: "t1" }, error: null });
    const tournamentDecklists = makeNode();
    tournamentDecklists._resp = {
      data: [{ id: "dl1", deck_id: "linked-1", published_deck_id: null, participant_id: "p1", participants: { name: "Timmy" } }],
      error: null,
    };
    userClientImpl = makeClient({ tournaments, tournament_decklists: tournamentDecklists, participants: makeNode() });
    mockBuildStateFromSupabase.mockResolvedValue(null);

    const submissions = makeNode();
    submissions._resp = {
      data: [
        {
          participant_id: "p1",
          deck_id: submittedFrom,
          is_legal: true,
          deckcheck_issues: null,
          deck_snapshot: {
            deckName: "Timmy's Submitted Deck",
            deckFormat: "Limited",
            cards: [
              { name: "Snapshot Card", set: "TPC", imgFile: "snap.jpg", quantity: 1, zone: "main" },
              { name: "Snapshot Card Two", set: "TPC", imgFile: "snap2.jpg", quantity: 1, zone: "main" },
              { name: "Reserve Card", set: "TPC", imgFile: "reserve.jpg", quantity: 1, zone: "reserve" },
            ],
          },
        },
      ],
      error: null,
    };
    // The linked deck's chosen cover is the list's second card, so using it swaps the derived order.
    const decks = makeNode();
    decks.maybeSingle.mockResolvedValue({
      data: { preview_card_1: cover, preview_card_2: null, ...linkedDeck },
      error: null,
    });
    decks.single.mockResolvedValue({ data: { id: "new-deck-1" }, error: null });
    adminImpl = makeClient({
      tournament_deck_submissions: submissions,
      decks,
      deck_cards: makeNode(),
      tournament_decklists: tournamentDecklists,
    });
    return { decks };
  }

  it("a chosen Reserve card stays the cover", async () => {
    const { decks } = setup({ user_id: "player1", visibility: "private" }, "linked-1", "reserve.jpg");

    await publishTournamentDecklistsAction("t1", "Limited");

    expect(decks.insert.mock.calls[0][0].preview_card_1).toBe("reserve.jpg");
  });

  it("someone else's private deck on the link row lends no cover", async () => {
    const { decks } = setup({ user_id: "victim1", visibility: "private" }, "player-deck-1");

    const r = await publishTournamentDecklistsAction("t1", "Limited");

    expect(r).toEqual({ success: true, published: 1, failed: 0 });
    const published = decks.insert.mock.calls[0][0];
    expect(published.preview_card_1).toBe("snap.jpg");
    expect(published.preview_card_2).toBe("snap2.jpg");
  });

  it("the player's private deck the list was submitted from keeps its chosen cover", async () => {
    const { decks } = setup({ user_id: "player1", visibility: "private" }, "linked-1");

    await publishTournamentDecklistsAction("t1", "Limited");

    expect(decks.insert.mock.calls[0][0].preview_card_1).toBe("snap2.jpg");
  });

  it("the host's own private deck, and anyone's unlisted deck, keep their chosen cover", async () => {
    const own = setup({ user_id: "host1", visibility: "private" }, "player-deck-1");
    await publishTournamentDecklistsAction("t1", "Limited");
    expect(own.decks.insert.mock.calls[0][0].preview_card_1).toBe("snap2.jpg");

    const unlisted = setup({ user_id: "someoneElse", visibility: "unlisted" }, "player-deck-1");
    await publishTournamentDecklistsAction("t1", "Limited");
    expect(unlisted.decks.insert.mock.calls[0][0].preview_card_1).toBe("snap2.jpg");
  });
});

// Publishing works player by player: a copy that exists is refreshed where it
// is (same address), a missing one is made, and what failed is counted.
describe("publishTournamentDecklistsAction — per player", () => {
  const SNAPSHOT = {
    deckName: "Submitted Deck",
    deckFormat: "Limited",
    cards: [{ name: "Snapshot Card", set: "TPC", imgFile: "snap.jpg", quantity: 3, zone: "main" }],
  };

  function setup(rows: { id: string; participant_id: string; published_deck_id: string | null; name: string }[]) {
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });

    const tournaments = makeNode();
    tournaments.single.mockResolvedValue({ data: { name: "Spring Open" }, error: null });
    tournaments.maybeSingle.mockResolvedValue({ data: { id: "t1" }, error: null }); // requireHost

    const tournamentDecklists = makeNode();
    tournamentDecklists._resp = {
      data: rows.map((r) => ({
        id: r.id,
        deck_id: null,
        published_deck_id: r.published_deck_id,
        participant_id: r.participant_id,
        participants: { name: r.name, place: null },
      })),
      error: null,
    };
    const participants = makeNode();
    userClientImpl = makeClient({ tournaments, tournament_decklists: tournamentDecklists, participants });

    mockBuildStateFromSupabase.mockResolvedValue({ fake: "state" });
    mockComputeFinalStandings.mockReturnValue(rows.map((r, i) => ({ participantId: r.participant_id, place: i + 1 })));

    const submissions = makeNode();
    submissions._resp = {
      data: rows.map((r) => ({
        participant_id: r.participant_id,
        is_legal: true,
        deckcheck_issues: null,
        deck_snapshot: SNAPSHOT,
      })),
      error: null,
    };
    const decks = makeNode();
    const deckCards = makeNode();
    adminImpl = makeClient({
      tournament_deck_submissions: submissions,
      decks,
      deck_cards: deckCards,
      tournament_decklists: tournamentDecklists,
    });
    return { tournaments, tournamentDecklists, decks, deckCards };
  }

  it("a copy that already exists gets the current list, at the same address", async () => {
    const { tournamentDecklists, decks, deckCards } = setup([
      { id: "dl1", participant_id: "p1", published_deck_id: "pub-1", name: "Timmy" },
    ]);
    decks.maybeSingle.mockResolvedValue({ data: { id: "pub-1" }, error: null });

    const r = await publishTournamentDecklistsAction("t1", "Limited");

    expect(r).toEqual({ success: true, published: 1, failed: 0 });
    expect(decks.insert).not.toHaveBeenCalled();
    expect(decks.update).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Timmy - 1st Place - Spring Open", card_count: 3, visibility: "public" })
    );
    expect(decks.eq).toHaveBeenCalledWith("id", "pub-1");
    expect(decks.eq).toHaveBeenCalledWith("user_id", REDEMPTIONCCG_USER_ID);
    // Old cards out, current cards in.
    expect(deckCards.delete).toHaveBeenCalledTimes(1);
    expect(deckCards.eq).toHaveBeenCalledWith("deck_id", "pub-1");
    expect(deckCards.insert).toHaveBeenCalledWith([
      { deck_id: "pub-1", card_name: "Snapshot Card", card_set: "TPC", card_img_file: "snap.jpg", quantity: 3, zone: "main" },
    ]);
    expect(tournamentDecklists.update).not.toHaveBeenCalled();
  });

  it("a deck attached after publishing gets its own copy; the others keep theirs", async () => {
    const { tournamentDecklists, decks } = setup([
      { id: "dl1", participant_id: "p1", published_deck_id: "pub-1", name: "Timmy" },
      { id: "dl2", participant_id: "p2", published_deck_id: null, name: "Sally" },
    ]);
    decks.maybeSingle.mockResolvedValue({ data: { id: "pub-1" }, error: null });
    decks.single.mockResolvedValue({ data: { id: "new-2" }, error: null });

    const r = await publishTournamentDecklistsAction("t1", "Limited");

    expect(r).toEqual({ success: true, published: 2, failed: 0 });
    expect(decks.insert).toHaveBeenCalledTimes(1);
    expect(decks.insert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: REDEMPTIONCCG_USER_ID, name: "Sally - 2nd Place - Spring Open" })
    );
    expect(tournamentDecklists.update).toHaveBeenCalledTimes(1);
    expect(tournamentDecklists.update).toHaveBeenCalledWith({ published_deck_id: "new-2" });
  });

  it("a copy that cannot be made is counted as failed, not as published", async () => {
    const { decks } = setup([{ id: "dl1", participant_id: "p1", published_deck_id: null, name: "Timmy" }]);
    decks.single.mockResolvedValue({ data: null, error: { message: "boom" } });

    const r = await publishTournamentDecklistsAction("t1", "Limited");

    expect(r).toEqual({ success: true, published: 0, failed: 1 });
  });

  it("cards that cannot be written are counted as failed", async () => {
    const { decks, deckCards } = setup([{ id: "dl1", participant_id: "p1", published_deck_id: null, name: "Timmy" }]);
    decks.single.mockResolvedValue({ data: { id: "new-1" }, error: null });
    deckCards._resp = { data: null, error: { message: "boom" } };

    const r = await publishTournamentDecklistsAction("t1", "Limited");

    expect(r).toEqual({ success: true, published: 0, failed: 1 });
  });

  it("a new copy the event cannot be pointed at is taken back down", async () => {
    const { tournamentDecklists, decks } = setup([
      { id: "dl1", participant_id: "p1", published_deck_id: null, name: "Timmy" },
    ]);
    decks.single.mockResolvedValue({ data: { id: "new-1" }, error: null });
    // The link-row read succeeds; the write that stores the pointer does not.
    tournamentDecklists.update.mockImplementation(() => ({
      eq: async () => ({ data: null, error: { message: "boom" } }),
    }));

    const r = await publishTournamentDecklistsAction("t1", "Limited");

    expect(r).toEqual({ success: true, published: 0, failed: 1 });
    expect(decks.delete).toHaveBeenCalledTimes(1);
    expect(decks.in).toHaveBeenCalledWith("id", ["new-1"]);
  });

  it("a copy that cannot be refreshed is not replaced by a second public copy", async () => {
    const { tournamentDecklists, decks } = setup([
      { id: "dl1", participant_id: "p1", published_deck_id: "pub-1", name: "Timmy" },
    ]);
    decks.maybeSingle.mockResolvedValue({ data: null, error: { message: "boom" } });

    const r = await publishTournamentDecklistsAction("t1", "Limited");

    expect(r).toEqual({ success: true, published: 0, failed: 1 });
    expect(decks.insert).not.toHaveBeenCalled();
    expect(tournamentDecklists.update).not.toHaveBeenCalled();
  });
});

// On a published event the public page shows copies, so a host change to one
// player's deck has to reach that player's copy.
describe("public copy follows host changes on a published event", () => {
  const CARDS = [{ name: "Card A", set: "TPC", imgFile: "a", quantity: 50, zone: "main" }];
  const SNAPSHOT = { deckName: "D1", deckFormat: "Limited", cards: CARDS };

  function setup(link: { published_deck_id: string | null; name: string; place: number }) {
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });
    mockCleanSnapshotCards.mockImplementation((c: any) => c);
    mockCheckSnapshotCards.mockResolvedValue({ isLegal: true, issues: [], hasUnresolvedCards: false });
    mockBuildDeckSubmission.mockResolvedValue({ success: true, snapshot: SNAPSHOT, isLegal: true, issues: [] });

    const tournaments = makeNode();
    // requireHost, the format lookup and the name lookup all read this row.
    tournaments._resp = {
      data: { id: "t1", name: "Spring Open", deck_format: "Limited", decklists_published: true },
      error: null,
    };
    const tournamentDecklists = makeNode();
    tournamentDecklists.single.mockResolvedValue({ data: null, error: null }); // attach: no row yet
    tournamentDecklists._resp = {
      data: [
        {
          id: "dl1",
          deck_id: null,
          published_deck_id: link.published_deck_id,
          participant_id: "p1",
          participants: { name: link.name, place: link.place },
        },
      ],
      error: null,
    };
    userClientImpl = makeClient({ tournaments, tournament_decklists: tournamentDecklists });

    const participants = makeNode();
    participants._resp = { data: { id: "p1" }, error: null };
    const submissions = makeNode();
    submissions.maybeSingle.mockResolvedValue({ data: { id: "s1", deck_snapshot: SNAPSHOT }, error: null });
    submissions._resp = {
      data: [{ participant_id: "p1", is_legal: true, deckcheck_issues: null, deck_snapshot: SNAPSHOT }],
      error: null,
    };
    const decks = makeNode();
    const deckCards = makeNode();
    const adminDecklists = makeNode();
    adminImpl = makeClient({
      participants,
      tournament_deck_submissions: submissions,
      decks,
      deck_cards: deckCards,
      tournament_decklists: adminDecklists,
    });
    return { tournaments, tournamentDecklists, decks, deckCards, adminDecklists };
  }

  it("host corrects a list: that player's public copy gets the corrected cards", async () => {
    const { tournaments, tournamentDecklists, decks, deckCards } = setup({
      published_deck_id: "pub-1",
      name: "Timmy",
      place: 2,
    });
    decks.maybeSingle.mockResolvedValue({ data: { id: "pub-1" }, error: null });

    const r = await updateSubmissionAsHostAction("t1", "p1", CARDS);

    expect(r).toEqual({ success: true, isLegal: true, issues: [], publicCopyUpdated: true });
    // Only this player's copy, named from the place already saved: standings are not recomputed.
    expect(tournamentDecklists.eq).toHaveBeenCalledWith("participant_id", "p1");
    expect(mockBuildStateFromSupabase).not.toHaveBeenCalled();
    expect(decks.update).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Timmy - 2nd Place - Spring Open", card_count: 50 })
    );
    expect(decks.insert).not.toHaveBeenCalled();
    expect(deckCards.insert).toHaveBeenCalledWith([
      { deck_id: "pub-1", card_name: "Card A", card_set: "TPC", card_img_file: "a", quantity: 50, zone: "main" },
    ]);
    expect(tournaments.update).not.toHaveBeenCalled();
  });

  it("host corrects a list but the copy cannot be refreshed: saved, and says the public copy is stale", async () => {
    const { decks } = setup({ published_deck_id: "pub-1", name: "Timmy", place: 2 });
    decks.maybeSingle.mockResolvedValue({ data: null, error: { message: "boom" } });

    const r = await updateSubmissionAsHostAction("t1", "p1", CARDS);

    expect(r).toEqual({ success: true, isLegal: true, issues: [], publicCopyUpdated: false });
  });

  it("host attaches a deck: it gets a public copy straight away", async () => {
    const { decks, adminDecklists } = setup({ published_deck_id: null, name: "Sally", place: 3 });
    // The attach's access check reads the deck first: a public deck of the player's.
    decks.maybeSingle.mockResolvedValueOnce({ data: { user_id: "sally1", visibility: "public" }, error: null });
    decks.single.mockResolvedValue({ data: { id: "new-1" }, error: null });

    const r = await attachDeckToParticipantAction("t1", "p1", "deck-1");

    expect(r).toEqual({ success: true, publicCopyUpdated: true });
    expect(decks.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: REDEMPTIONCCG_USER_ID,
        name: "Sally - 3rd Place - Spring Open",
        visibility: "public",
      })
    );
    expect(adminDecklists.update).toHaveBeenCalledWith({ published_deck_id: "new-1" });
    expect(mockBuildStateFromSupabase).not.toHaveBeenCalled();
  });
});

// ─── refreshFinalPlacesAction (repair after the end) ────────────────────

describe("refreshFinalPlacesAction", () => {
  it("is a no-op while the tournament is still running", async () => {
    const tournaments = makeNode();
    tournaments.maybeSingle.mockResolvedValue({ data: { name: "Spring Open", has_ended: false }, error: null });
    const participants = makeNode();
    userClientImpl = makeClient({ tournaments, participants });

    const r = await refreshFinalPlacesAction("t1");

    expect(r).toEqual({ success: true, renamed: 0 });
    expect(mockBuildStateFromSupabase).not.toHaveBeenCalled();
    expect(participants.update).not.toHaveBeenCalled();
  });

  it("ended tournament: re-persists places through persistFinalPlaces and renames published copies", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "host1" } } });

    const tournaments = makeNode();
    // First read: the has_ended probe; second: requireHost's ownership probe.
    tournaments.maybeSingle
      .mockResolvedValueOnce({ data: { name: "Spring Open", has_ended: true }, error: null })
      .mockResolvedValueOnce({ data: { id: "t1" }, error: null });
    const participants = makeNode();
    participants._resp = { data: null, error: null };
    const tournamentDecklists = makeNode();
    tournamentDecklists._resp = {
      data: [
        { participant_id: "p1", published_deck_id: "pub-1", participants: { name: "Timmy" } },
        { participant_id: "p2", published_deck_id: "pub-2", participants: { name: "Sally" } },
      ],
      error: null,
    };
    userClientImpl = makeClient({ tournaments, participants, tournament_decklists: tournamentDecklists });

    const decks = makeNode();
    decks._resp = { data: null, error: null };
    adminImpl = makeClient({ decks });

    mockBuildStateFromSupabase.mockResolvedValue({ fake: "state" });
    // The corrected standings: Sally now 1st, Timmy 2nd.
    mockComputeFinalStandings.mockReturnValue([
      { participantId: "p2", place: 1 },
      { participantId: "p1", place: 2 },
    ]);

    const r = await refreshFinalPlacesAction("t1");

    expect(r).toEqual({ success: true, renamed: 2 });
    // Same placement-save path as publishing.
    expect(mockBuildStateFromSupabase).toHaveBeenCalledWith(userClientImpl, "t1");
    expect(participants.update).toHaveBeenCalledWith({ place: 1 });
    expect(participants.update).toHaveBeenCalledWith({ place: 2 });
    expect(participants.update).toHaveBeenCalledWith({ place: null });
    // Published copies renamed with the same "Name - Nth Place - Event" rule.
    expect(decks.update).toHaveBeenCalledWith({ name: "Sally - 1st Place - Spring Open" });
    expect(decks.update).toHaveBeenCalledWith({ name: "Timmy - 2nd Place - Spring Open" });
    expect(decks.eq).toHaveBeenCalledWith("id", "pub-1");
    expect(decks.eq).toHaveBeenCalledWith("id", "pub-2");
    expect(decks.eq).toHaveBeenCalledWith("user_id", REDEMPTIONCCG_USER_ID);
  });

  it("ended but nothing published: saves places, renames nothing, never touches the admin client", async () => {
    const tournaments = makeNode();
    tournaments.maybeSingle.mockResolvedValue({ data: { name: "Spring Open", has_ended: true }, error: null });
    const participants = makeNode();
    participants._resp = { data: null, error: null };
    const tournamentDecklists = makeNode();
    tournamentDecklists._resp = { data: [], error: null };
    userClientImpl = makeClient({ tournaments, participants, tournament_decklists: tournamentDecklists });

    mockBuildStateFromSupabase.mockResolvedValue({ fake: "state" });
    mockComputeFinalStandings.mockReturnValue([{ participantId: "p1", place: 1 }]);

    const r = await refreshFinalPlacesAction("t1");

    expect(r).toEqual({ success: true, renamed: 0 });
    expect(participants.update).toHaveBeenCalledWith({ place: 1 });
    expect(adminImpl).toBeNull();
  });
});
