import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { earnedByWinning, winsOnAccount } from "../aiWins";
import { earn, earnedBefore, keptHere } from "../earn";
import { ACHIEVEMENT_GROUPS, withEarned } from "../list";

/** An account that already has `has`, or none when signed out; `broken` fails every save. */
function supabase({ has = [] as string[], signedIn = true, broken = false } = {}) {
  const account = new Set(has);
  const client = {
    auth: { getSession: async () => ({ data: { session: signedIn ? { user: { id: "u1" } } : null } }) },
    from: () => ({
      upsert: async (rows: { user_id: string; achievement: string }[]) => {
        if (broken) return { error: { message: "no such table" } };
        rows.forEach((r) => account.add(r.achievement));
        return { error: null };
      },
      select: () => ({ eq: async () => ({ data: broken ? null : [...account].map((achievement) => ({ achievement })) }) }),
    }),
  };
  return { client: client as unknown as Parameters<typeof earn>[0], account };
}

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
});

describe("earning", () => {
  it("saves to the account", async () => {
    const { client, account } = supabase({ has: ["a"] });
    expect(await earn(client, ["a", "b"])).toBe(true);
    expect([...account]).toEqual(["a", "b"]);
    expect(keptHere()).toEqual([]);
  });

  it("keeps them on the device while signed out, and moves them over later", async () => {
    const out = supabase({ signedIn: false });
    expect(await earn(out.client, ["a"])).toBe(false);
    expect(await earn(out.client, ["a", "b"])).toBe(false);
    expect(keptHere()).toEqual(["a", "b"]);
    expect(await earnedBefore(out.client)).toEqual(["a", "b"]);

    const { client, account } = supabase();
    expect(await earn(client, [])).toBe(true);
    expect([...account]).toEqual(["a", "b"]);
    expect(keptHere()).toEqual([]);
  });

  it("loses nothing when a save fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await earn(supabase({ broken: true }).client, ["a"])).toBe(false);
    expect(keptHere()).toEqual(["a"]);
  });

  it("knows what is on the account and what is still on the device", async () => {
    await earn(supabase({ signedIn: false }).client, ["a"]);
    expect(await earnedBefore(supabase({ has: ["b"] }).client)).toEqual(["a", "b"]);
    expect(await earnedBefore(supabase({ has: ["b"], broken: true }).client)).toEqual(["a"]);
  });
});

describe("beating the computer", () => {
  /** An account whose ai_games holds these wins; null when the read fails. */
  const player = (wins: string[] | null, signedIn = true) =>
    ({
      auth: { getSession: async () => ({ data: { session: signedIn ? { user: { id: "u1" } } : null } }) },
      from: () => ({ select: () => ({ eq: () => ({ eq: async () => ({ data: wins && wins.map((id) => ({ id })) }) }) }) }),
    }) as unknown as Parameters<typeof earn>[0];

  it("gives the first at one win and the second at ten, counting a game once", () => {
    for (let n = 1; n <= 9; n++) expect(earnedByWinning(`g${n}`, [])).toEqual(["ai-win"]);
    expect(earnedByWinning("g9", [])).toEqual(["ai-win"]);
    expect(earnedByWinning("g10", [])).toEqual(["ai-win", "ai-wins-10"]);
  });

  it("adds the wins on the account, without counting one that is in both places twice", () => {
    const nine = [...Array.from({ length: 8 }, (_, n) => `a${n}`), "here"];
    expect(earnedByWinning("here", nine)).toEqual(["ai-win"]);
    expect(earnedByWinning("next", nine)).toEqual(["ai-win", "ai-wins-10"]);
  });

  it("knows the account's wins: none when signed out or when they cannot be read", async () => {
    expect(await winsOnAccount(player(["a"]))).toEqual(["a"]);
    expect(await winsOnAccount(player(["a"], false))).toEqual([]);
    expect(await winsOnAccount(player(null))).toEqual([]);
  });
});

describe("the list", () => {
  const keys = ACHIEVEMENT_GROUPS.flatMap((g) => g.achievements.map((a) => a.key));
  const one = [{ achievement: keys[0], earnedAt: "2026-12-24T20:00:00Z" }];

  it("has no key twice", () => {
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("names every achievement in the insert policy", () => {
    const sql = readFileSync("supabase/migrations/150_ai_win_achievements.sql", "utf8");
    const allowed = [...sql.matchAll(/'((?:magi|ai)-[a-z0-9-]+)'/g)].map((m) => m[1]);
    expect(allowed.sort()).toEqual([...keys].sort());
  });

  it("shows other players only what someone has", () => {
    expect(withEarned(one, true).flatMap((g) => g.achievements.map((a) => a.key))).toEqual([keys[0]]);
    expect(withEarned([], true)).toEqual([]);
  });

  it("says nothing of a secret one until it is earned", () => {
    const camel = { achievement: "magi-camel", earnedAt: null };
    const [before] = withEarned(one, false);
    expect(before.achievements.map((a) => a.key)).not.toContain("magi-camel");
    expect(before.total).toBe(4);
    const [after] = withEarned([...one, camel], false);
    expect(after.achievements.map((a) => a.key)).toContain("magi-camel");
    expect(after.total).toBe(5);
  });

  it("keeps earned ones, and drops the rest, once a group is closed", () => {
    const [group] = ACHIEVEMENT_GROUPS;
    const open = group.open;
    group.open = false;
    expect(withEarned(one, false)[0].achievements.map((a) => a.key)).toEqual([keys[0]]);
    group.open = true;
    expect(withEarned(one, false)[0].achievements).toHaveLength(group.achievements.filter((a) => !a.secret).length);
    group.open = open;
  });
});
