import { describe, it, expect, vi, beforeEach } from "vitest";
import { FakeDb } from "./_fakeSupabase";

let userClient: any = null;
let adminClient: any = null;
vi.mock("@/utils/supabase/server", () => ({ createClient: vi.fn(async () => userClient) }));
vi.mock("@/lib/pricing/supabase-admin", () => ({ getSupabaseAdmin: vi.fn(() => adminClient) }));

import { resolveTournamentAccess, tournamentAccess } from "@/lib/tournament/access";

const T = "11111111-1111-4111-8111-111111111111";
const T2 = "22222222-2222-4222-8222-222222222222";
const HOST = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const JUDGE = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const OTHER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

let db: FakeDb;
function as(userId: string | null) {
  userClient = db.user(userId);
  adminClient = db.admin();
}

beforeEach(() => {
  db = new FakeDb({
    tournaments: [
      { id: T, host_id: HOST },
      { id: T2, host_id: OTHER },
    ],
    tournament_judges: [
      { tournament_id: T, user_id: JUDGE, accepted_at: null },
      // A judge of another event: must never count for T.
      { tournament_id: T2, user_id: OTHER, accepted_at: "2026-12-01T00:00:00Z" },
    ],
  });
});

describe("tournamentAccess", () => {
  it("signed out: null, nothing read", async () => {
    as(null);
    expect(await tournamentAccess(T)).toBeNull();
    expect(db.reads).toEqual([]);
  });

  it("an id that is not a UUID string: null, nothing read", async () => {
    as(HOST);
    for (const bad of [undefined, null, 42, {}, "t1", `${T} `]) {
      expect(await tournamentAccess(bad)).toBeNull();
    }
    expect(db.reads).toEqual([]);
  });

  it("host: role host, the judge table is never read", async () => {
    as(HOST);
    expect(await tournamentAccess(T)).toEqual({ userId: HOST, role: "host", accepted: true });
    expect(db.reads.map((r) => r.table)).toEqual(["tournaments"]);
  });

  it("host, even when the judge table is missing or failing", async () => {
    as(HOST);
    db.failing.set("tournament_judges", { message: 'relation "tournament_judges" does not exist' });
    expect(await tournamentAccess(T)).toMatchObject({ role: "host" });
  });

  it("judge: role judge, accepted from accepted_at", async () => {
    as(JUDGE);
    expect(await tournamentAccess(T)).toEqual({ userId: JUDGE, role: "judge", accepted: false });
    db.rows("tournament_judges")[0].accepted_at = "2026-12-05T10:00:00Z";
    expect(await tournamentAccess(T)).toEqual({ userId: JUDGE, role: "judge", accepted: true });
  });

  it("a judge of another tournament: null", async () => {
    // OTHER hosts T2 and judges T2, and has no row for T.
    as(OTHER);
    expect(await tournamentAccess(T)).toBeNull();
  });

  it("neither host nor judge: null", async () => {
    as("dddddddd-dddd-4ddd-8ddd-dddddddddddd");
    expect(await tournamentAccess(T)).toBeNull();
  });

  it("the judge read fails: null", async () => {
    as(JUDGE);
    db.failing.set("tournament_judges", { message: "boom" });
    expect(await tournamentAccess(T)).toBeNull();
  });
});

// A judge who joined by the invite link and then joined the same event as a player (design 2026-12-06 §6.3).
describe("tournamentAccess: link judges who play", () => {
  const LINKER = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  beforeEach(() => {
    db.rows("tournament_judges").push({ tournament_id: T, user_id: LINKER, accepted_at: "2026-12-06T10:00:00Z", via_link: true });
  });

  it("a link judge with no seat has access", async () => {
    as(LINKER);
    expect(await tournamentAccess(T)).toEqual({ userId: LINKER, role: "judge", accepted: true });
    expect(await resolveTournamentAccess(T)).toEqual({
      access: { userId: LINKER, role: "judge", accepted: true },
      refusedAsPlayer: false,
    });
  });

  it("a link judge with a seat in this event is refused", async () => {
    db.rows("participants").push({ id: "p1", tournament_id: T, user_id: LINKER, name: "Linker" });
    as(LINKER);
    expect(await tournamentAccess(T)).toBeNull();
    expect(await resolveTournamentAccess(T)).toEqual({ access: null, refusedAsPlayer: true });
  });

  it("a seat in another event doesn't count", async () => {
    db.rows("participants").push({ id: "p2", tournament_id: T2, user_id: LINKER, name: "Linker" });
    as(LINKER);
    expect(await tournamentAccess(T)).toMatchObject({ role: "judge" });
  });

  it("a failed seat read refuses", async () => {
    as(LINKER);
    db.failing.set("participants", { message: "boom" });
    expect(await resolveTournamentAccess(T)).toEqual({ access: null, refusedAsPlayer: false });
  });

  it("a judge the host added by username keeps access while playing, as in #815", async () => {
    db.rows("participants").push({ id: "p3", tournament_id: T, user_id: JUDGE, name: "Judge" });
    as(JUDGE);
    expect(await tournamentAccess(T)).toEqual({ userId: JUDGE, role: "judge", accepted: false });
    // No seat lookup for a judge the host chose.
    expect(db.reads.map((r) => r.table)).not.toContain("participants");
  });

  it("the host never reads participants", async () => {
    as(HOST);
    await tournamentAccess(T);
    expect(db.reads.map((r) => r.table)).toEqual(["tournaments"]);
  });
});
