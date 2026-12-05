import { describe, it, expect } from "vitest";
import { joinSetupView, type JoinSetupInput } from "../joinSetup";

const NAME_ONLY = "Players will be asked for a name only.";
const LOCK_NOTE = "Decklists are already in. Change the format in the Settings tab.";

const input = (over: Partial<JoinSetupInput> = {}): JoinSetupInput => ({
  category: "Unofficial",
  format: "Other",
  requireDecklists: false,
  checked: 0,
  ...over,
});

describe("joinSetupView: the format row", () => {
  it("an official category's format is read-only and set by the category", () => {
    const v = joinSetupView(input({ category: "Type 2", format: "T2" }));
    expect(v.formatControl).toBe("readonly");
    expect(v.formatNote).toBe("Set by the category");
  });

  it("an event with no category points at Settings", () => {
    const v = joinSetupView(input({ category: null }));
    expect(v.formatControl).toBe("readonly");
    expect(v.formatNote).toBe("Set in the Settings tab");
  });

  it("an Unofficial event picks its format here", () => {
    const v = joinSetupView(input({ format: "Limited" }));
    expect(v.formatControl).toBe("select");
    expect(v.formatNote).toBeNull();
  });

  it("locks once lists with a deck check result are on record", () => {
    const v = joinSetupView(input({ format: "T2", checked: 1 }));
    expect(v.formatControl).toBe("locked");
    expect(v.formatNote).toBe(LOCK_NOTE);
  });

  it("stays open on an Other event, whatever is on record", () => {
    const v = joinSetupView(input({ format: "Other", checked: 3 }));
    expect(v.formatControl).toBe("select");
    expect(v.formatNote).toBeNull();
  });

  it("a mis-picked format with only unchecked lists on record can still be undone", () => {
    // Other -> T2 on an event whose hand-attached lists never got a result: none has a verdict to protect.
    const v = joinSetupView(input({ format: "T2", checked: 0 }));
    expect(v.formatControl).toBe("select");
  });
});

describe("joinSetupView: the decklist checkbox", () => {
  it("can be required with a format, and says what players will do", () => {
    const on = joinSetupView(input({ format: "T2", requireDecklists: true }));
    expect(on.canRequire).toBe(true);
    expect(on.requireHint).toBe("Players sign in and submit a deck that passes deck check for T2.");
    const off = joinSetupView(input({ format: "Paragon" }));
    expect(off.canRequire).toBe(true);
    expect(off.requireHint).toBe(NAME_ONLY);
  });

  it("an Unofficial event at Other can require a list, collected without a deck check", () => {
    const off = joinSetupView(input());
    expect(off.canRequire).toBe(true);
    expect(off.requireHint).toBe(NAME_ONLY);
    const on = joinSetupView(input({ requireDecklists: true }));
    expect(on.requireHint).toBe("Players sign in and submit a deck. There is no deck check without a format.");
  });

  it("an event with no category and no format can require one too", () => {
    const v = joinSetupView(input({ category: null, requireDecklists: true }));
    expect(v.canRequire).toBe(true);
    expect(v.requireHint).toBe("Players sign in and submit a deck. There is no deck check without a format.");
  });

  it("an official draft or sealed event cannot, and says why", () => {
    const v = joinSetupView(input({ category: "Booster Draft", format: "Other" }));
    expect(v.canRequire).toBe(false);
    expect(v.canToggle).toBe(false);
    expect(v.requireHint).toBe(
      `${NAME_ONLY} Draft and sealed decks are built after joining, so they aren't collected here.`
    );
  });

  it("a draft event that somehow requires lists can still be unticked", () => {
    const v = joinSetupView(input({ category: "Sealed Deck", format: "Other", requireDecklists: true }));
    expect(v.canRequire).toBe(false);
    expect(v.canToggle).toBe(true);
    expect(v.requireHint).toBe(
      "Players sign in and submit a deck. Draft and sealed decks are built after joining, so untick this to let them join with a name."
    );
  });

  it("the box can be used whenever a list can be required", () => {
    expect(joinSetupView(input({ format: "T2" })).canToggle).toBe(true);
    expect(joinSetupView(input()).canToggle).toBe(true);
  });

  it("never tells the host to use a control the dialog has disabled", () => {
    const formats = ["Limited", "Unlimited", "Teams", "T2", "Paragon", "Other"] as const;
    for (const format of formats) {
      for (const checked of [0, 2]) {
        const v = joinSetupView(input({ format, checked }));
        if (v.formatControl === "locked") expect(v.requireHint).not.toContain("Pick a format above");
        if (!v.canRequire) expect(v.formatControl).toBe("select");
      }
    }
  });
});
