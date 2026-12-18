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

/** A load that answers when the test says so. */
function deferred() {
  let answer!: (v: unknown) => void;
  const promise = new Promise((r) => { answer = r; });
  return { promise, answer };
}

const at = (ms: number) => vi.setSystemTime(new Date(Date.UTC(2026, 11, 18) + ms));

beforeEach(() => {
  loadMyDeckListAction.mockReset();
  vi.useFakeTimers({ toFake: ["Date"] });
  at(0);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("deck list early load", () => {
  it("a picker opening after the row was reached reads the load already asked for", async () => {
    const { startDeckListLoad, takeDeckListLoad } = await freshModule();
    loadMyDeckListAction.mockResolvedValue(ok("a"));

    startDeckListLoad();
    const result = await takeDeckListLoad();

    expect(loadMyDeckListAction).toHaveBeenCalledTimes(1);
    expect(result).toEqual(ok("a"));
  });

  it("reaching the row again while the load is still out does not ask again", async () => {
    const { startDeckListLoad } = await freshModule();
    loadMyDeckListAction.mockReturnValue(deferred().promise);

    startDeckListLoad();
    at(4_000);
    startDeckListLoad();

    expect(loadMyDeckListAction).toHaveBeenCalledTimes(1);
  });

  it("an answer just back is used", async () => {
    const { startDeckListLoad, takeDeckListLoad } = await freshModule();
    loadMyDeckListAction.mockResolvedValue(ok("a"));

    startDeckListLoad();
    await flush();
    at(1_000);
    const result = await takeDeckListLoad();

    expect(loadMyDeckListAction).toHaveBeenCalledTimes(1);
    expect(result).toEqual(ok("a"));
  });

  // The row is crossed on the way to Delete Deck: the answer comes back, nobody
  // reads it, the deck is deleted, and Load Deck is opened a few seconds later.
  it("an answer nobody read is not used a few seconds later: the list may have changed", async () => {
    const { startDeckListLoad, takeDeckListLoad } = await freshModule();
    loadMyDeckListAction
      .mockResolvedValueOnce(ok("before delete"))
      .mockResolvedValueOnce(ok("after delete"));

    startDeckListLoad();
    await flush();
    at(3_000);
    startDeckListLoad();
    const result = await takeDeckListLoad();

    expect(loadMyDeckListAction).toHaveBeenCalledTimes(2);
    expect(result).toEqual(ok("after delete"));
  });

  it("a load still out after five seconds is not waited on", async () => {
    const { startDeckListLoad, takeDeckListLoad } = await freshModule();
    loadMyDeckListAction
      .mockReturnValueOnce(deferred().promise)
      .mockResolvedValueOnce(ok("new"));

    startDeckListLoad();
    at(6_000);
    const result = await takeDeckListLoad();

    expect(loadMyDeckListAction).toHaveBeenCalledTimes(2);
    expect(result).toEqual(ok("new"));
  });

  it("after a save, a new deck or a delete, the load asked for before is dropped", async () => {
    const { startDeckListLoad, takeDeckListLoad, forgetDeckListLoad } = await freshModule();
    loadMyDeckListAction
      .mockResolvedValueOnce(ok("before save"))
      .mockResolvedValueOnce(ok("after save"));

    startDeckListLoad();
    await flush();
    forgetDeckListLoad();
    const result = await takeDeckListLoad();

    expect(loadMyDeckListAction).toHaveBeenCalledTimes(2);
    expect(result).toEqual(ok("after save"));
  });

  it("a load serves one picker: the next picker asks again", async () => {
    const { startDeckListLoad, takeDeckListLoad } = await freshModule();
    loadMyDeckListAction
      .mockResolvedValueOnce(ok("first"))
      .mockResolvedValueOnce(ok("second"));

    startDeckListLoad();
    await takeDeckListLoad();
    await flush();
    const result = await takeDeckListLoad();

    expect(loadMyDeckListAction).toHaveBeenCalledTimes(2);
    expect(result).toEqual(ok("second"));
  });

  it("a picker's double read before the answer comes back asks once (React's dev double effect)", async () => {
    const { startDeckListLoad, takeDeckListLoad } = await freshModule();
    loadMyDeckListAction.mockResolvedValue(ok("a"));

    startDeckListLoad();
    const [one, two] = await Promise.all([takeDeckListLoad(), takeDeckListLoad()]);

    expect(loadMyDeckListAction).toHaveBeenCalledTimes(1);
    expect(one).toEqual(two);
  });

  it("a failed load is not kept: the picker asks again", async () => {
    const { startDeckListLoad, takeDeckListLoad } = await freshModule();
    loadMyDeckListAction
      .mockResolvedValueOnce({ success: false, error: "Failed to load decks", decks: [] })
      .mockResolvedValueOnce(ok("retry"));

    startDeckListLoad();
    await flush();
    const result = await takeDeckListLoad();

    expect(loadMyDeckListAction).toHaveBeenCalledTimes(2);
    expect(result).toEqual(ok("retry"));
  });

  it("a load that threw is not kept either", async () => {
    const { startDeckListLoad, takeDeckListLoad } = await freshModule();
    loadMyDeckListAction
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(ok("retry"));

    startDeckListLoad();
    await flush();
    const result = await takeDeckListLoad();

    expect(loadMyDeckListAction).toHaveBeenCalledTimes(2);
    expect(result).toEqual(ok("retry"));
  });

  it("with nothing asked for, a picker asks for itself", async () => {
    const { takeDeckListLoad } = await freshModule();
    loadMyDeckListAction.mockResolvedValue(ok("a"));

    const result = await takeDeckListLoad();

    expect(loadMyDeckListAction).toHaveBeenCalledTimes(1);
    expect(result).toEqual(ok("a"));
  });
});
