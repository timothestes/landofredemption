import { describe, it, expect, vi, beforeEach } from "vitest";

// Must match the specifier actions.ts imports, or the mock silently doesn't
// apply and this test hits the network.
vi.mock("../../../utils/supabase/server", () => ({
  createClient: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@/utils/deckcheck", () => ({
  checkDeck: vi.fn(async () => ({ valid: true, issues: [] })),
}));

import { createClient } from "../../../utils/supabase/server";
import { loadMyDeckListAction } from "../actions";

type Row = Record<string, any>;

/** A client that records every request it is asked to make. */
function fakeClient(userId: string | null, decks: Row[], failWith: string | null = null) {
  const calls = { from: [] as string[], select: [] as string[], rpc: [] as string[] };
  const client = {
    auth: {
      getUser: async () => ({ data: { user: userId ? { id: userId } : null }, error: null }),
    },
    rpc: (name: string) => {
      calls.rpc.push(name);
      return Promise.resolve({ data: [], error: null });
    },
    from: (table: string) => {
      calls.from.push(table);
      let rows = decks;
      const q: any = {};
      q.select = (columns: string) => { calls.select.push(columns); return q; };
      q.eq = (col: string, val: any) => { rows = rows.filter((r) => r[col] === val); return q; };
      q.order = (col: string, { ascending }: { ascending: boolean }) => {
        rows = [...rows].sort((a, b) => (a[col] < b[col] ? -1 : 1) * (ascending ? 1 : -1));
        return q;
      };
      q.then = (onFulfilled: any, onRejected: any) =>
        Promise.resolve(
          failWith ? { data: null, error: { message: failWith } } : { data: rows, error: null },
        ).then(onFulfilled, onRejected);
      return q;
    },
  } as any;
  return { client, calls };
}

const ME = "me";

const DECKS: Row[] = [
  { id: "old", user_id: ME, name: "Old", format: "Type 1", card_count: 50, updated_at: "2026-12-01T00:00:00Z" },
  { id: "new", user_id: ME, name: "New", format: "Type 2", card_count: 100, updated_at: "2026-12-17T00:00:00Z" },
  { id: "theirs", user_id: "someone-else", name: "Theirs", format: "Type 1", card_count: 56, updated_at: "2026-12-18T00:00:00Z" },
];

beforeEach(() => {
  vi.mocked(createClient).mockReset();
});

describe("loadMyDeckListAction", () => {
  it("lists my decks, newest first, with their stored card counts", async () => {
    const { client } = fakeClient(ME, DECKS);
    vi.mocked(createClient).mockResolvedValue(client);

    const result = await loadMyDeckListAction();

    expect(result.success).toBe(true);
    expect(result.decks.map((d) => [d.id, d.card_count])).toEqual([["new", 100], ["old", 50]]);
  });

  it("asks for the decks alone: no card rows, tags or prices", async () => {
    const { client, calls } = fakeClient(ME, DECKS);
    vi.mocked(createClient).mockResolvedValue(client);

    await loadMyDeckListAction();

    expect(calls.from).toEqual(["decks"]);
    expect(calls.rpc).toEqual([]);
    expect(calls.select).toHaveLength(1);
    expect(calls.select[0]).not.toContain("deck_cards");
    expect(calls.select[0]).not.toContain("*");
  });

  it("refuses a signed-out caller without querying", async () => {
    const { client, calls } = fakeClient(null, DECKS);
    vi.mocked(createClient).mockResolvedValue(client);

    const result = await loadMyDeckListAction();

    expect(result.success).toBe(false);
    expect(result.decks).toEqual([]);
    expect(calls.from).toEqual([]);
  });

  it("reports a failed query as a failure, not an empty list", async () => {
    const { client } = fakeClient(ME, DECKS, "boom");
    vi.mocked(createClient).mockResolvedValue(client);

    const result = await loadMyDeckListAction();

    expect(result.success).toBe(false);
    expect(result.decks).toEqual([]);
  });
});
