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
      let columns: string[] | null = null;
      const q: any = {};
      q.select = (list: string) => {
        calls.select.push(list);
        columns = list.split(",").map((c) => c.trim());
        return q;
      };
      // Like PostgREST, answer with the selected columns only.
      const project = (r: Row) =>
        columns ? Object.fromEntries(columns.filter((c) => c in r).map((c) => [c, r[c]])) : r;
      q.eq = (col: string, val: any) => { rows = rows.filter((r) => r[col] === val); return q; };
      q.order = (col: string, { ascending }: { ascending: boolean }) => {
        rows = [...rows].sort((a, b) => (a[col] < b[col] ? -1 : 1) * (ascending ? 1 : -1));
        return q;
      };
      q.then = (onFulfilled: any, onRejected: any) =>
        Promise.resolve(
          failWith ? { data: null, error: { message: failWith } } : { data: rows.map(project), error: null },
        ).then(onFulfilled, onRejected);
      return q;
    },
  } as any;
  return { client, calls };
}

const ME = "me";

/** A whole decks row, as the table holds it. */
function deck(id: string, user_id: string, card_count: number, updated_at: string): Row {
  return {
    id,
    user_id,
    name: id,
    description: "long text a picker never shows",
    format: "Paragon",
    paragon: "Ruth",
    card_count,
    updated_at,
    preview_card_1: "cover-1.jpg",
    preview_card_2: "cover-2.jpg",
    deckcheck_issues: [{ big: "json" }],
    is_public: false,
  };
}

const DECKS: Row[] = [
  deck("old", ME, 50, "2026-12-01T00:00:00Z"),
  deck("new", ME, 100, "2026-12-17T00:00:00Z"),
  deck("theirs", "someone-else", 56, "2026-12-18T00:00:00Z"),
];

// Every field a deck picker reads: MyDeckList (id, name, format, card_count,
// updated_at), DeckCovers (format, paragon, both covers), the join picker
// (the same plus paragon) and the generator (id, name, format).
const PICKER_FIELDS = [
  "card_count", "format", "id", "name", "paragon", "preview_card_1", "preview_card_2", "updated_at",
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

  it("returns every field the pickers read, and nothing else", async () => {
    const { client } = fakeClient(ME, DECKS);
    vi.mocked(createClient).mockResolvedValue(client);

    const result = await loadMyDeckListAction();

    for (const d of result.decks) expect(Object.keys(d).sort()).toEqual(PICKER_FIELDS);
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
