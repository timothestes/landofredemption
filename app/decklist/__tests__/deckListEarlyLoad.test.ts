import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// One mock function for every fresh copy of the module (resetModules re-runs
// the factory, so the function is made outside it).
const { loadMyDeckListAction } = vi.hoisted(() => ({ loadMyDeckListAction: vi.fn() }));

// Resolves to app/decklist/actions, the module deckListEarlyLoad.ts imports
// as "../actions" from app/decklist/card-search.
vi.mock("../actions", () => ({ loadMyDeckListAction }));

const ok = (name: string) => ({ success: true, decks: [{ id: name, name }] });

/** A fresh copy of the module, so each test starts with nothing asked for. */
async function freshModule() {
  vi.resetModules();
  return import("../card-search/deckListEarlyLoad");
}

/** Let settled promises run their handlers. */
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  vi.mocked(loadMyDeckListAction).mockReset();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-18T00:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("deck list early load", () => {
  it("a picker opening after the row was reached reads the load already asked for", async () => {
    const { startDeckListLoad, takeDeckListLoad } = await freshModule();
    vi.mocked(loadMyDeckListAction).mockResolvedValue(ok("a") as any);

    startDeckListLoad();
    const result = await takeDeckListLoad();

    expect(loadMyDeckListAction).toHaveBeenCalledTimes(1);
    expect(result).toEqual(ok("a"));
  });

  it("reaching the row again within ten seconds does not ask again", async () => {
    const { startDeckListLoad } = await freshModule();
    vi.mocked(loadMyDeckListAction).mockResolvedValue(ok("a") as any);

    startDeckListLoad();
    vi.setSystemTime(new Date("2026-12-18T00:00:09Z"));
    startDeckListLoad();

    expect(loadMyDeckListAction).toHaveBeenCalledTimes(1);
  });

  it("a load older than ten seconds is not used", async () => {
    const { startDeckListLoad, takeDeckListLoad } = await freshModule();
    vi.mocked(loadMyDeckListAction)
      .mockResolvedValueOnce(ok("old") as any)
      .mockResolvedValueOnce(ok("new") as any);

    startDeckListLoad();
    vi.setSystemTime(new Date("2026-12-18T00:00:11Z"));
    const result = await takeDeckListLoad();

    expect(loadMyDeckListAction).toHaveBeenCalledTimes(2);
    expect(result).toEqual(ok("new"));
  });

  it("a load serves one picker: the next picker asks again", async () => {
    const { startDeckListLoad, takeDeckListLoad } = await freshModule();
    vi.mocked(loadMyDeckListAction)
      .mockResolvedValueOnce(ok("first") as any)
      .mockResolvedValueOnce(ok("second") as any);

    startDeckListLoad();
    await takeDeckListLoad();
    await flush();
    const result = await takeDeckListLoad();

    expect(loadMyDeckListAction).toHaveBeenCalledTimes(2);
    expect(result).toEqual(ok("second"));
  });

  it("a picker's double read before the answer comes back asks once (React's dev double effect)", async () => {
    const { startDeckListLoad, takeDeckListLoad } = await freshModule();
    vi.mocked(loadMyDeckListAction).mockResolvedValue(ok("a") as any);

    startDeckListLoad();
    const [one, two] = await Promise.all([takeDeckListLoad(), takeDeckListLoad()]);

    expect(loadMyDeckListAction).toHaveBeenCalledTimes(1);
    expect(one).toEqual(two);
  });

  it("a failed load is not kept: the picker asks again", async () => {
    const { startDeckListLoad, takeDeckListLoad } = await freshModule();
    vi.mocked(loadMyDeckListAction)
      .mockResolvedValueOnce({ success: false, error: "Failed to load decks", decks: [] } as any)
      .mockResolvedValueOnce(ok("retry") as any);

    startDeckListLoad();
    await flush();
    const result = await takeDeckListLoad();

    expect(loadMyDeckListAction).toHaveBeenCalledTimes(2);
    expect(result).toEqual(ok("retry"));
  });

  it("a load that threw is not kept either", async () => {
    const { startDeckListLoad, takeDeckListLoad } = await freshModule();
    vi.mocked(loadMyDeckListAction)
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(ok("retry") as any);

    startDeckListLoad();
    await flush();
    const result = await takeDeckListLoad();

    expect(loadMyDeckListAction).toHaveBeenCalledTimes(2);
    expect(result).toEqual(ok("retry"));
  });

  it("with nothing asked for, a picker asks for itself", async () => {
    const { takeDeckListLoad } = await freshModule();
    vi.mocked(loadMyDeckListAction).mockResolvedValue(ok("a") as any);

    const result = await takeDeckListLoad();

    expect(loadMyDeckListAction).toHaveBeenCalledTimes(1);
    expect(result).toEqual(ok("a"));
  });
});
